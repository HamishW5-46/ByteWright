import type { Codec } from "./types";

export const binary: Codec = {
  id: "binary",
  name: "Binary",
  description: "Base-2 byte representation",

  encode(input) {
    return Array.from(input, (byte) => byte.toString(2).padStart(8, "0")).join(
      " ",
    );
  },

  decode(input) {
    const bits = input.replace(/\s/g, "");

    if (bits.length % 8 !== 0 || !/^[01]*$/.test(bits)) {
      throw new Error("Invalid binary input");
    }

    const bytes = bits.match(/.{8}/g) ?? [];

    return Uint8Array.from(bytes, (byte) => parseInt(byte, 2));
  },
};
