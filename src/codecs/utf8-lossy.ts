import type { Codec } from "./types";

export const utf8Lossy: Codec = {
  id: "utf8-lossy",
  name: "Plaintext (UTF-8, lossy)",
  description: "Replace invalid UTF-8 sequences with replacement characters",

  encode(input) {
    return new TextDecoder("utf-8", {
      fatal: false,
      ignoreBOM: true,
    }).decode(input);
  },

  decode(input) {
    return new TextEncoder().encode(input);
  },
};
