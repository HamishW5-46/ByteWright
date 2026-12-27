export const INSPECTION_LIMIT = 1024 * 1024;
export const STRING_LIMIT = 500;

export interface StringMatch {
  offset: number;
  text: string;
}

export interface Inspection {
  format: string;
  details: Record<string, string>;
  strings: StringMatch[];
  stringsTruncated: boolean;
  hex: string;
  inspectedBytes: number;
}

function starts(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return offset >= 0 && offset + signature.length <= bytes.length &&
    signature.every((byte, index) => bytes[offset + index] === byte);
}

function machineName(machine: number): string {
  const names: Record<number, string> = {
    0x14c: 'x86', 0x8664: 'x86-64', 0xaa64: 'ARM64', 0x1c4: 'ARM Thumb-2',
  };
  return names[machine] ?? `0x${machine.toString(16)}`;
}

export function extractStrings(bytes: Uint8Array, minimum = 4, maxMatches = STRING_LIMIT) {
  const matches: StringMatch[] = [];
  let start = -1;
  let truncated = false;
  for (let i = 0; i <= bytes.length; i++) {
    const printable = i < bytes.length && bytes[i] >= 32 && bytes[i] <= 126;
    if (printable) {
      if (start === -1) start = i;
    } else if (start !== -1) {
      if (i - start >= minimum) {
        if (matches.length >= maxMatches) { truncated = true; break; }
        const text = new TextDecoder().decode(bytes.subarray(start, Math.min(i, start + 512)));
        matches.push({ offset: start, text: text + (i - start > 512 ? '…' : '') });
      }
      start = -1;
    }
  }
  return { matches, truncated };
}

export function hexPreview(bytes: Uint8Array, limit = 512): string {
  const rows: string[] = [];
  for (let offset = 0; offset < Math.min(bytes.length, limit); offset += 16) {
    const row = bytes.subarray(offset, Math.min(offset + 16, limit));
    const hex = Array.from(row, byte => byte.toString(16).padStart(2, '0')).join(' ');
    const ascii = Array.from(row, byte => byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.').join('');
    rows.push(`${offset.toString(16).padStart(8, '0')}  ${hex.padEnd(47)}  |${ascii}|`);
  }
  return rows.join('\n');
}

export function inspectBytes(input: Uint8Array): Inspection {
  const bytes = input.subarray(0, INSPECTION_LIMIT);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let format = 'Unknown binary';
  const details: Record<string, string> = {};

  if (starts(bytes, [0x4d, 0x5a])) {
    format = 'MZ executable signature';
    if (bytes.length >= 64) {
      const pe = view.getUint32(0x3c, true);
      if (starts(bytes, [0x50, 0x45, 0, 0], pe) && pe + 24 <= bytes.length) {
        format = 'Windows PE';
        const machine = view.getUint16(pe + 4, true);
        const sectionCount = view.getUint16(pe + 6, true);
        const optSize = view.getUint16(pe + 20, true);
        const opt = pe + 24;
        details.Architecture = machineName(machine);
        details.Sections = String(sectionCount);
        details['PE header offset'] = '0x' + pe.toString(16);
        if (optSize >= 2 && opt + optSize <= bytes.length) {
          const magic = view.getUint16(opt, true);
          const is32 = magic === 0x10b, is64 = magic === 0x20b;
          if (is32 || is64) {
            details['Header type'] = is64 ? 'PE32+' : 'PE32';
            const countOffset = is64 ? 108 : 92;
            const dirOffset = is64 ? 112 : 96;
            const clrOffset = dirOffset + 14 * 8;
            if (optSize >= clrOffset + 8 && view.getUint32(opt + countOffset, true) >= 15) {
              const rva = view.getUint32(opt + clrOffset, true);
              const size = view.getUint32(opt + clrOffset + 4, true);
              details['CLR directory'] = rva && size ? 'Present (possible .NET assembly)' : 'Not present';
            }
          }
        }
      } else {
        details.Note = 'No complete PE header found in inspected bytes.';
      }
    }
  } else if (starts(bytes, [0x7f, 0x45, 0x4c, 0x46])) {
    format = 'ELF';
    if (bytes.length >= 6) {
      details.Class = bytes[4] === 2 ? '64-bit' : bytes[4] === 1 ? '32-bit' : 'Unknown';
      details.Endianness = bytes[5] === 1 ? 'Little-endian' : bytes[5] === 2 ? 'Big-endian' : 'Unknown';
    }
  } else if (starts(bytes, [0, 0x61, 0x73, 0x6d])) {
    format = 'WebAssembly';
    if (bytes.length >= 8) details.Version = String(view.getUint32(4, true));
  } else if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10])) {
    format = 'PNG';
  } else if (starts(bytes, [0xff, 0xd8, 0xff])) {
    format = 'JPEG';
  } else if (starts(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    format = 'PDF';
  } else if ([[0x50, 0x4b, 3, 4], [0x50, 0x4b, 5, 6], [0x50, 0x4b, 7, 8]].some(s => starts(bytes, s))) {
    format = 'ZIP or ZIP-based container';
  } else if (starts(bytes, [0x1f, 0x8b])) {
    format = 'Gzip';
  }
  const strings = extractStrings(bytes);
  return {
    format, details, strings: strings.matches, stringsTruncated: strings.truncated,
    hex: hexPreview(bytes), inspectedBytes: bytes.length,
  };
}
