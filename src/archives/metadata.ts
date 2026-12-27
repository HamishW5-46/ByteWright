function starts(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return bytes.length >= offset + signature.length &&
    signature.every((byte, index) => bytes[offset + index] === byte);
}

export function archiveFormatHint(bytes: Uint8Array): string {
  if ([[80, 75, 3, 4], [80, 75, 5, 6], [80, 75, 7, 8]].some(s => starts(bytes, s))) {
    return 'ZIP container';
  }
  if (starts(bytes, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00])) return 'RAR 5';
  if (starts(bytes, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x00])) return 'RAR 4';
  if (starts(bytes, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return '7z';
  if (starts(bytes, [0x1f, 0x8b])) return 'Gzip (may contain TAR)';
  if (starts(bytes, [0x42, 0x5a, 0x68])) return 'Bzip2 (may contain TAR)';
  if (starts(bytes, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) return 'XZ (may contain TAR)';
  if (starts(bytes, [0x75, 0x73, 0x74, 0x61, 0x72], 257)) return 'TAR (ustar)';
  return 'Unknown signature';
}

export function entryFlags(path: string, type: string, linkTarget: string | null): string[] {
  const flags: string[] = [];
  const normal = path.replace(/\\/g, '/');
  if (normal.startsWith('/') || /^[a-z]:/i.test(normal)) flags.push('Absolute or drive path');
  if (normal.split('/').includes('..')) flags.push('Parent traversal');
  if (Array.from(path).some(character => {
    const code = character.codePointAt(0) ?? 0;
    return code < 32 || (code >= 127 && code <= 159) ||
      (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
  })) flags.push('Control or bidi character');
  if (type === 'SymbolicLink') flags.push('Symbolic link');
  if (linkTarget !== null) flags.push('Link target present');
  if (type !== 'File' && type !== 'Directory' && type !== 'SymbolicLink') flags.push('Special or unknown entry type');
  return flags;
}

export function safeSize(value: number): number | null {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export function safeDate(value: number): string | null {
  const date = new Date(value);
  return value !== 0 && Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes.toLocaleString()} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / 1024 ** 2).toFixed(2)} MiB`;
}
