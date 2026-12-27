import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  inspectBytes,
  extractStrings,
  hexPreview,
  INSPECTION_LIMIT,
} from "../src/inspection/inspect";

const encoder = new TextEncoder();

function makePE(
  options: {
    machine?: number;
    magic?: number;
    optionalSize?: number;
    directories?: number;
    clrRva?: number;
    clrSize?: number;
  } = {},
): Uint8Array {
  const data = new Uint8Array(512);
  const pe = 128;
  const opt = pe + 24;
  const view = new DataView(data.buffer);
  const magic = options.magic ?? 0x10b;
  data.set([77, 90]);
  view.setUint32(60, pe, true);
  data.set([80, 69, 0, 0], pe);
  view.setUint16(pe + 4, options.machine ?? 0x14c, true);
  view.setUint16(pe + 6, 3, true);
  view.setUint16(
    pe + 20,
    options.optionalSize ?? (magic === 0x20b ? 240 : 224),
    true,
  );
  view.setUint16(opt, magic, true);
  const is64 = magic === 0x20b;
  view.setUint32(opt + (is64 ? 108 : 92), options.directories ?? 16, true);
  const clr = opt + (is64 ? 112 : 96) + 14 * 8;
  view.setUint32(clr, options.clrRva ?? 0, true);
  view.setUint32(clr + 4, options.clrSize ?? 0, true);
  return data;
}

describe("executable parsing boundaries", () => {
  it("recognises native PE32 and empty CLR directory", () => {
    const result = inspectBytes(makePE());
    assert.equal(result.format, "Windows PE");
    assert.equal(result.details.Architecture, "x86");
    assert.equal(result.details["Header type"], "PE32");
    assert.equal(result.details["CLR directory"], "Not present");
    assert.equal(result.details.Sections, "3");
    assert.equal(result.details["PE header offset"], "0x80");
  });

  it("identifies a CLR directory in PE32+", () => {
    const report = inspectBytes(
      makePE({ magic: 0x20b, machine: 0xaa64, clrRva: 0x1000, clrSize: 72 }),
    );
    assert.equal(report.details.Architecture, "ARM64");
    assert.equal(
      report.details["CLR directory"],
      "Present (possible .NET assembly)",
    );
  });

  it("requires both RVA and size for a populated CLR directory", () => {
    assert.equal(
      inspectBytes(makePE({ clrRva: 4096, clrSize: 0 })).details[
        "CLR directory"
      ],
      "Not present",
    );
    assert.equal(
      inspectBytes(makePE({ clrRva: 0, clrSize: 72 })).details["CLR directory"],
      "Not present",
    );
  });

  it("supports a machine ID with no known label", () => {
    assert.equal(
      inspectBytes(makePE({ machine: 0xffff })).details.Architecture,
      "0xffff",
    );
  });

  it("does not interpret undocumented optional-header magic as PE32/PE32+", () => {
    assert.equal(
      inspectBytes(makePE({ magic: 0x107 })).details["Header type"],
      undefined,
    );
  });

  it("does not read beyond a short optional header", () => {
    assert.equal(
      inspectBytes(makePE({ optionalSize: 1 })).details["Header type"],
      undefined,
    );
    assert.equal(
      inspectBytes(makePE({ optionalSize: 2 })).details["CLR directory"],
      undefined,
    );
    assert.equal(
      inspectBytes(makePE({ optionalSize: 0xffff })).details["Header type"],
      undefined,
    );
  });

  it("does not access CLR directory when directory count is too small", () => {
    assert.equal(
      inspectBytes(makePE({ directories: 14, clrRva: 4096, clrSize: 72 }))
        .details["CLR directory"],
      undefined,
    );
  });

  it("handles a truncated COFF header and non-zero byte offsets", () => {
    const pe = makePE();
    assert.equal(
      inspectBytes(pe.subarray(0, 132)).format,
      "MZ executable signature",
    );
    const padded = new Uint8Array(600);
    padded.set(pe, 17);
    assert.equal(
      inspectBytes(padded.subarray(17, 17 + pe.length)).format,
      "Windows PE",
    );
  });
});

describe("file signatures", () => {
  const signatures: { bytes: number[]; format: string }[] = [
    { bytes: [137, 80, 78, 71, 13, 10, 26, 10], format: "PNG" },
    { bytes: [255, 216, 255], format: "JPEG" },
    { bytes: [37, 80, 68, 70, 45], format: "PDF" },
    { bytes: [80, 75, 3, 4], format: "ZIP or ZIP-based container" },
    { bytes: [80, 75, 5, 6], format: "ZIP or ZIP-based container" },
    { bytes: [80, 75, 7, 8], format: "ZIP or ZIP-based container" },
    { bytes: [31, 139], format: "Gzip" },
    { bytes: [0, 1, 2], format: "Unknown binary" },
    { bytes: [], format: "Unknown binary" },
  ];

  for (const { bytes, format } of signatures) {
    it(`detects ${format} signature [${bytes.join(",")}]`, () => {
      assert.equal(inspectBytes(Uint8Array.from(bytes)).format, format);
    });
  }

  it("parses ELF classes and endianness, including unknown values", () => {
    const elf = [127, 69, 76, 70];
    assert.deepEqual(inspectBytes(Uint8Array.of(...elf, 2, 1)).details, {
      Class: "64-bit",
      Endianness: "Little-endian",
    });
    assert.deepEqual(inspectBytes(Uint8Array.of(...elf, 1, 2)).details, {
      Class: "32-bit",
      Endianness: "Big-endian",
    });
    assert.deepEqual(inspectBytes(Uint8Array.of(...elf, 0, 0)).details, {
      Class: "Unknown",
      Endianness: "Unknown",
    });
    assert.equal(inspectBytes(Uint8Array.from(elf)).details.Class, undefined);
  });

  it("does not read a missing WebAssembly version", () => {
    assert.equal(
      inspectBytes(Uint8Array.of(0, 97, 115, 109)).details.Version,
      undefined,
    );
  });
});

describe("bounded previews and ASCII extraction", () => {
  it("honours minimum length and records printable strings at EOF", () => {
    assert.deepEqual(extractStrings(encoder.encode("a\0hello"), 4), {
      matches: [{ offset: 2, text: "hello" }],
      truncated: false,
    });
  });

  it("honours the match limit and distinguishes exact limits from truncation", () => {
    const result = extractStrings(encoder.encode("abcd\0efgh"), 4, 1);
    assert.deepEqual(result.matches, [{ offset: 0, text: "abcd" }]);
    assert.equal(result.truncated, true);
    assert.equal(extractStrings(encoder.encode("abcd"), 4, 1).truncated, false);
  });

  it("truncates a long individual string to its intended display length", () => {
    const result = extractStrings(encoder.encode("A".repeat(513)));
    assert.equal(result.matches[0]?.text, "A".repeat(512) + "…");
  });

  it("displays printable bytes, nonprintable bytes, and offsets", () => {
    const data = new Uint8Array(18).fill(65);
    data[1] = 0;
    const lines = hexPreview(data).split("\n");
    assert.match(lines[0] ?? "", /^00000000 {2}41 00/);
    assert.match(lines[0] ?? "", /\|A\.A{14}\|$/);
    assert.match(lines[1] ?? "", /^00000010 {2}41 41/);
    assert.equal(hexPreview(data, 1).split("\n").length, 1);
    assert.equal(hexPreview(new Uint8Array()), "");
  });

  it("never inspects past the configured prefix limit", () => {
    const data = new Uint8Array(INSPECTION_LIMIT + 16);
    data.set(encoder.encode("OUTSIDE"), INSPECTION_LIMIT);
    const result = inspectBytes(data);
    assert.equal(result.inspectedBytes, INSPECTION_LIMIT);
    assert.equal(result.strings.length, 0);
  });
});
