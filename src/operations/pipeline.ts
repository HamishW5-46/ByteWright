export interface Operation {
  id: string;
  name: string;
  category: string;
  run(bytes: Uint8Array): Uint8Array | Promise<Uint8Array>;
}

interface CompatibleCodec {
  id: string;
  name: string;
  encode(bytes: Uint8Array): string;
  decode(text: string): Uint8Array;
}

export const MAX_INPUT_BYTES = 1024 * 1024;
export const MAX_STAGE_BYTES = 8 * 1024 * 1024;
export const MAX_STEPS = 20;

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export function codecOperations(
  codecs: Iterable<CompatibleCodec>,
): Operation[] {
  return Array.from(codecs).flatMap((codec) => {
    // Plaintext is already the pipeline's UTF-8 byte representation.
    if (codec.id === "utf8" || codec.id === "utf8-lossy") return [];
    return [
      {
        id: `encode:${codec.id}`,
        name: `Encode to ${codec.name}`,
        category: "Encoding",
        run: (bytes: Uint8Array) => {
          // Limit expansion before creating large textual representations.
          if (bytes.byteLength > MAX_INPUT_BYTES) {
            throw new Error("Encoding steps accept at most 1 MiB of input.");
          }
          return encoder.encode(codec.encode(bytes));
        },
      },
      {
        id: `decode:${codec.id}`,
        name: `Decode from ${codec.name}`,
        category: "Encoding",
        run: (bytes: Uint8Array) => codec.decode(decoder.decode(bytes)),
      },
    ];
  });
}

export const builtinOperations: Operation[] = [
  ...(["SHA-256", "SHA-384", "SHA-512"] as const).map((algorithm) => ({
    id: algorithm.toLowerCase(),
    name: algorithm,
    category: "Hashing",
    async run(bytes: Uint8Array) {
      if (!globalThis.crypto?.subtle) {
        throw new Error(
          "Hashing requires a secure context (HTTPS or localhost).",
        );
      }
      const hash = await crypto.subtle.digest(
        algorithm,
        new Uint8Array(bytes).buffer,
      );
      return encoder.encode(toHex(new Uint8Array(hash)));
    },
  })),
  {
    id: "reverse-bytes",
    name: "Reverse bytes",
    category: "Bytes",
    run: (bytes) => bytes.slice().reverse(),
  },
  {
    id: "json-format",
    name: "Format JSON",
    category: "Text",
    run: (bytes) => {
      if (bytes.byteLength > MAX_INPUT_BYTES) {
        throw new Error("JSON formatting accepts at most 1 MiB of input.");
      }
      return encoder.encode(
        JSON.stringify(JSON.parse(decoder.decode(bytes)), null, 2),
      );
    },
  },
  {
    id: "json-minify",
    name: "Minify JSON",
    category: "Text",
    run: (bytes) =>
      encoder.encode(JSON.stringify(JSON.parse(decoder.decode(bytes)))),
  },
];

export async function runPipeline(
  input: Uint8Array,
  steps: readonly Operation[],
): Promise<Uint8Array> {
  if (input.byteLength > MAX_INPUT_BYTES)
    throw new Error("Input exceeds 1 MiB.");
  if (steps.length > MAX_STEPS)
    throw new Error("Maximum 20 operations per pipeline.");
  let bytes: Uint8Array = input.slice();
  for (const [index, step] of steps.entries()) {
    try {
      bytes = await step.run(bytes);
      if (bytes.byteLength > MAX_STAGE_BYTES) {
        throw new Error("Intermediate output exceeds 8 MiB.");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Step ${index + 1} (${step.name}): ${message}`, {
        cause: error,
      });
    }
  }
  return bytes;
}

export function previewBytes(bytes: Uint8Array, limit = 8192) {
  const sample = bytes.subarray(0, limit);
  const truncated = bytes.byteLength > sample.byteLength;
  try {
    const text = new TextDecoder("utf-8", {
      fatal: true,
      ignoreBOM: true,
    }).decode(sample, { stream: truncated });
    // Avoid rendering binary control characters as if they were readable text.
    for (const character of text) {
      const code = character.charCodeAt(0);
      if (
        (code < 32 && code !== 9 && code !== 10 && code !== 13) ||
        code === 127
      ) {
        throw new Error("Binary");
      }
    }
    return { text, format: "UTF-8", truncated };
  } catch {
    return {
      text: toHex(sample).match(/.{2}/g)?.join(" ") ?? "",
      format: "Hexadecimal",
      truncated,
    };
  }
}
