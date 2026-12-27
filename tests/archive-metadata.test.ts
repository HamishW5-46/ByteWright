import { describe, expect, it } from 'vitest';
import { archiveFormatHint, entryFlags, safeDate, safeSize } from '../src/archives/metadata';

describe('archive metadata', () => {
  it('identifies signatures', () => {
    expect(archiveFormatHint(Uint8Array.of(80, 75, 3, 4))).toBe('ZIP container');
    expect(archiveFormatHint(Uint8Array.of(82, 97, 114, 33, 26, 7, 1, 0))).toBe('RAR 5');
    expect(archiveFormatHint(Uint8Array.of(82, 97, 114, 33, 26, 7, 0))).toBe('RAR 4');
    expect(archiveFormatHint(Uint8Array.of(55, 122, 188, 175, 39, 28))).toBe('7z');
    expect(archiveFormatHint(Uint8Array.of(31, 139))).toContain('Gzip');
    const tar = new Uint8Array(512);
    tar.set(new TextEncoder().encode('ustar'), 257);
    expect(archiveFormatHint(tar)).toBe('TAR (ustar)');
    expect(archiveFormatHint(new Uint8Array())).toBe('Unknown signature');
  });

  it('flags paths and links without changing them', () => {
    expect(entryFlags('folder/file.txt', 'File', null)).toEqual([]);
    expect(entryFlags('../escape.txt', 'File', null)).toContain('Parent traversal');
    expect(entryFlags('C:\\folder\\file', 'File', null)).toContain('Absolute or drive path');
    expect(entryFlags('link', 'SymbolicLink', '../outside')).toContain('Symbolic link');
  });

  it('handles invalid sizes and dates', () => {
    expect(safeSize(-1)).toBeNull();
    expect(safeSize(Infinity)).toBeNull();
    expect(safeSize(1234)).toBe(1234);
    expect(safeDate(NaN)).toBeNull();
    expect(safeDate(0)).toBeNull();
  });
});
