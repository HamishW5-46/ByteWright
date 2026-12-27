import { describe, expect, it } from 'vitest';
import { builtinOperations, codecOperations, previewBytes, runPipeline } from '../src/operations/pipeline';
import { inspectBytes, extractStrings } from '../src/inspection/inspect';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

describe('transformation pipeline', () => {
  it('runs SHA-256 followed by reversing bytes', async () => {
    const sha = builtinOperations.find(item => item.id === 'sha-256')!;
    const reverse = builtinOperations.find(item => item.id === 'reverse-bytes')!;
    const output = await runPipeline(encoder.encode('abc'), [sha, reverse]);
    expect(decoder.decode(output)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'.split('').reverse().join(''));
  });

  it('adapts codecs to byte-oriented operations', async () => {
    const [encode, decode] = codecOperations([{
      id: 'example', name: 'Example',
      encode: bytes => Array.from(bytes).join(','),
      decode: text => Uint8Array.from(text.split(',').map(Number)),
    }]);
    expect(await runPipeline(Uint8Array.of(0, 255), [encode!, decode!])).toEqual(Uint8Array.of(0, 255));
  });

  it('labels non-text previews', () => {
    expect(previewBytes(Uint8Array.of(0, 255)).format).toBe('Hexadecimal');
  });

  it('reports failing step', async () => {
    const operation = builtinOperations.find(item => item.id === 'json-format')!;
    await expect(runPipeline(encoder.encode('{'), [operation])).rejects.toThrow('Step 1');
  });
});

describe('file inspection', () => {
  it('recognises WASM and extracts version', () => {
    const report = inspectBytes(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0));
    expect(report.format).toBe('WebAssembly');
    expect(report.details.Version).toBe('1');
  });

  it('handles truncated and invalid PE headers', () => {
    expect(inspectBytes(Uint8Array.of(77, 90)).format).toBe('MZ executable signature');
    const bytes = new Uint8Array(64);
    bytes.set([77, 90]);
    new DataView(bytes.buffer).setUint32(60, 0xffffffff, true);
    expect(inspectBytes(bytes).format).toBe('MZ executable signature');
  });

  it('identifies a synthetic PE header', () => {
    const bytes = new Uint8Array(512);
    const view = new DataView(bytes.buffer);
    bytes.set([77, 90]);
    view.setUint32(60, 128, true);
    bytes.set([80, 69, 0, 0], 128);
    view.setUint16(132, 0x8664, true);
    view.setUint16(148, 240, true);
    view.setUint16(152, 0x20b, true);
    const report = inspectBytes(bytes);
    expect(report.format).toBe('Windows PE');
    expect(report.details.Architecture).toBe('x86-64');
    expect(report.details['Header type']).toBe('PE32+');
  });

  it('extracts printable strings with offsets', () => {
    expect(extractStrings(Uint8Array.of(0, 65, 66, 67, 68, 0)).matches)
      .toEqual([{ offset: 1, text: 'ABCD' }]);
  });
});
