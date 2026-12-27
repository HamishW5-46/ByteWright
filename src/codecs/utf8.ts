import type { Codec } from "./types";

export const utf8: Codec = {
  id: "utf8",
  name: "Plaintext (UTF-8)",
  description: "UTF-8 encoded Unicode text",

  encode(input) {
    return new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(input);
  },

  decode(input) {
    return new TextEncoder().encode(input);
  },
};
