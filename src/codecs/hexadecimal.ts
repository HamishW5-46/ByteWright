import type { Codec } from "./types";

export const hexadecimal: Codec = {
  id: "hex",
  name: "Hexadecimal",
  description: "Base-16 byte representation",

  encode(input) {
    return Array.from(input, (byte) => byte.toString(16).padStart(2, "0")).join(
      " ",
    );
  },

  decode(input) {
    const hex = input.replace(/\s/g, "");

    if (hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) {
      throw new Error("Invalid hexadecimal input");
    }

    const bytes = hex.match(/.{2}/g) ?? [];

    return Uint8Array.from(bytes, (byte) => parseInt(byte, 16));
  },
};
