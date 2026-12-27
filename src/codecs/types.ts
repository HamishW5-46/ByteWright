export interface Codec {
  id: string;
  name: string;
  description: string;

  encode(input: Uint8Array): string;
  decode(input: string): Uint8Array;
}
