import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { getCodec } from "../src/codecs/registry";
import { convert } from "../src/utils/convert";

describe("byte representation codecs", () => {
  const bytes = Uint8Array.from({ length: 256 }, (_, index) => index);

  for (const id of ["base64", "hex", "binary"]) {
    it(`${id}: preserves every possible byte value`, () => {
      const codec = getCodec(id);
      assert.deepEqual(codec.decode(codec.encode(bytes)), bytes);
    });

    it(`${id}: handles empty input in both directions`, () => {
      const codec = getCodec(id);
      assert.equal(codec.encode(new Uint8Array()), "");
      assert.deepEqual(codec.decode(""), new Uint8Array());
    });
  }

  it("pads binary octets and groups them with spaces", () => {
    assert.equal(
      getCodec("binary").encode(Uint8Array.of(0, 1, 128, 255)),
      "00000000 00000001 10000000 11111111",
    );
  });

  it("decodes binary with mixed whitespace", () => {
    assert.deepEqual(
      getCodec("binary").decode("00000000\n11111111\t01000001"),
      Uint8Array.of(0, 255, 65),
    );
  });

  it("rejects malformed binary even when length is divisible by eight", () => {
    assert.throws(() => getCodec("binary").decode("00000002"));
  });

  it("rejects short binary fragments", () => {
    assert.throws(() => getCodec("binary").decode("0101"));
  });

  it("parses uppercase hexadecimal separated by whitespace", () => {
    assert.deepEqual(
      getCodec("hex").decode("00 FF\nA0\t12"),
      Uint8Array.of(0, 255, 160, 18),
    );
  });

  it("rejects odd-length and invalid hexadecimal independently", () => {
    assert.throws(() => getCodec("hex").decode("a"));
    assert.throws(() => getCodec("hex").decode("zz"));
  });

  it("preserves UTF-8 bytes and counts them separately from string length", () => {
    const result = convert("é🌏", "utf8", "hex");
    assert.equal(result.byteLength, 6);
    assert.deepEqual(
      getCodec("hex").decode(result.output),
      Uint8Array.of(0xc3, 0xa9, 0xf0, 0x9f, 0x8c, 0x8f),
    );
  });

  it("rejects unknown codec identifiers", () => {
    assert.throws(() => getCodec("does-not-exist"), /Unsupported codec/);
  });
});

describe("strict and lossy Unicode", () => {
  it("rejects malformed UTF-8 in strict mode", () => {
    assert.throws(() => getCodec("utf8").encode(Uint8Array.of(0xff)));
  });

  it("replaces invalid UTF-8 bytes in lossy mode", () => {
    assert.equal(
      getCodec("utf8-lossy").encode(Uint8Array.of(65, 255, 66)),
      "A\uFFFDB",
    );
  });

  it("decodes valid Unicode text to real UTF-8 bytes in lossy mode", () => {
    assert.deepEqual(
      getCodec("utf8-lossy").decode("é🌏"),
      new TextEncoder().encode("é🌏"),
    );
  });

  it("preserves the UTF-8 BOM as a code point in both modes", () => {
    const bytes = Uint8Array.of(0xef, 0xbb, 0xbf, 65);
    assert.equal(getCodec("utf8").encode(bytes), "\uFEFFA");
    assert.equal(getCodec("utf8-lossy").encode(bytes), "\uFEFFA");
  });

  it("demonstrates explicitly that lossy conversion cannot reconstruct invalid bytes", () => {
    const codec = getCodec("utf8-lossy");
    const malformed = Uint8Array.of(255);
    assert.notDeepEqual(codec.decode(codec.encode(malformed)), malformed);
    assert.deepEqual(
      codec.decode(codec.encode(malformed)),
      Uint8Array.of(0xef, 0xbf, 0xbd),
    );
  });
});
