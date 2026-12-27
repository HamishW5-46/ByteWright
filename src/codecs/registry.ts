import type { Codec } from "./types";
import { utf8 } from "./utf8";
import { utf8Lossy } from "./utf8-lossy";
import { base64 } from "./base64";
import { binary } from "./binary";
import { hexadecimal } from "./hexadecimal";

export const codecs = new Map<string, Codec>(
  [utf8, utf8Lossy, base64, binary, hexadecimal].map((codec) => [
    codec.id,
    codec,
  ]),
);

export function getCodec(id: string): Codec {
  const codec = codecs.get(id);

  if (!codec) {
    throw new Error(`Unsupported codec: ${id}`);
  }

  return codec;
}
