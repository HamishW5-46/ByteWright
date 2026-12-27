import { describe, it } from "vitest";
import assert from "node:assert/strict";
import {
  archiveFormatHint,
  entryFlags,
  safeDate,
  safeSize,
  formatBytes,
} from "../src/archives/metadata";

describe("archive metadata edge cases", () => {
  it("recognises compressed TAR signatures and alternate ZIP headers", () => {
    assert.equal(
      archiveFormatHint(Uint8Array.of(66, 90, 104)),
      "Bzip2 (may contain TAR)",
    );
    assert.equal(
      archiveFormatHint(Uint8Array.of(253, 55, 122, 88, 90, 0)),
      "XZ (may contain TAR)",
    );
    assert.equal(
      archiveFormatHint(Uint8Array.of(80, 75, 5, 6)),
      "ZIP container",
    );
    assert.equal(
      archiveFormatHint(Uint8Array.of(80, 75, 7, 8)),
      "ZIP container",
    );
  });

  it("does not identify truncated signatures as complete formats", () => {
    assert.equal(
      archiveFormatHint(Uint8Array.of(82, 97, 114, 33, 26, 7)),
      "Unknown signature",
    );
    assert.equal(archiveFormatHint(Uint8Array.of(80, 75)), "Unknown signature");
  });

  it("flags absolute, UNC, drive-relative and traversal paths", () => {
    for (const path of ["/root/file", "\\\\server\\share", "C:relative.txt"]) {
      assert.ok(
        entryFlags(path, "File", null).includes("Absolute or drive path"),
      );
    }
    assert.ok(
      entryFlags("folder\\..\\file", "File", null).includes("Parent traversal"),
    );
    assert.deepEqual(entryFlags("folder/..hidden/file", "File", null), []);
  });

  it("flags control and bidi characters but not ordinary Unicode", () => {
    for (const point of [0, 31, 127, 159, 0x202e, 0x2067]) {
      assert.ok(
        entryFlags("foo" + String.fromCodePoint(point), "File", null).includes(
          "Control or bidi character",
        ),
      );
    }
    assert.deepEqual(entryFlags("資料/🌏.txt", "File", null), []);
  });

  it("flags link targets and unknown or special types", () => {
    assert.ok(
      entryFlags("hardlink", "File", "target").includes("Link target present"),
    );
    for (const type of ["Socket", "BlockDevice", "Invalid"]) {
      assert.ok(
        entryFlags("entry", type, null).includes(
          "Special or unknown entry type",
        ),
      );
    }
    assert.deepEqual(entryFlags("folder/", "Directory", null), []);
  });

  it("rejects unreliable sizes but accepts zero", () => {
    for (const invalid of [
      -1,
      NaN,
      Infinity,
      0.5,
      Number.MAX_SAFE_INTEGER + 1,
    ]) {
      assert.equal(safeSize(invalid), null);
    }
    assert.equal(safeSize(0), 0);
  });

  it("formats valid modification dates consistently as UTC", () => {
    assert.equal(safeDate(Date.UTC(2026, 0, 1)), "2026-01-01T00:00:00.000Z");
    assert.equal(safeDate(Infinity), null);
  });

  it("formats bytes at unit boundaries", () => {
    assert.equal(formatBytes(0), "0 B");
    assert.equal(formatBytes(1024), "1.0 KiB");
    assert.equal(formatBytes(1536), "1.5 KiB");
    assert.equal(formatBytes(1024 ** 2), "1.00 MiB");
    assert.equal(formatBytes(1024 ** 2 * 2.5), "2.50 MiB");
  });
});
