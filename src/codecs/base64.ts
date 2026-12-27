import type { Codec } from "./types";

export const base64: Codec = {
  id: "base64",
  name: "Base64",
  description: "RFC 4648 Base64 encoding",

  encode(input) {
    let binary = "";

    for (const byte of input) {
      binary += String.fromCharCode(byte);
    }

    return btoa(binary);
  },

  decode(input) {
    const normalized = input.replace(/\s/g, "");
    const decoded = atob(normalized);

    return Uint8Array.from(decoded, (char) => char.charCodeAt(0));
  },
};
