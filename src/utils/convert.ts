import { getCodec } from "../codecs/registry";

export interface ConversionResult {
  output: string;
  byteLength: number;
  bytes: Uint8Array;
}

export function decodeInput(input: string, source: string): Uint8Array {
  return getCodec(source).decode(input);
}

export function convertBytes(
  bytes: Uint8Array,
  destination: string,
): ConversionResult {
  return {
    output: getCodec(destination).encode(bytes),
    byteLength: bytes.byteLength,
    bytes,
  };
}

export function convert(
  input: string,
  source: string,
  destination: string,
): ConversionResult {
  return convertBytes(decodeInput(input, source), destination);
}
