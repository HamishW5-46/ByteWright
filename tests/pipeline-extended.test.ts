import { describe, it } from "vitest";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  builtinOperations,
  codecOperations,
  MAX_INPUT_BYTES,
  MAX_STAGE_BYTES,
  MAX_STEPS,
  previewBytes,
  runPipeline,
  toHex,
  type Operation,
} from "../src/operations/pipeline";
import { codecs } from "../src/codecs/registry";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function builtin(id: string): Operation {
  const operation = builtinOperations.find((item) => item.id === id);
  assert.ok(operation, `Missing builtin: ${id}`);
  return operation;
}

describe("pipeline transformations", () => {
  it("excludes UTF-8 presentation codecs from the operation registry", () => {
    const operations = codecOperations(codecs.values());
    assert.equal(
      operations.some((op) => /^(encode|decode):utf8(?:-lossy)?$/.test(op.id)),
      false,
    );
    assert.ok(operations.some((op) => op.id === "encode:base64"));
  });

  it("round-trips full byte ranges through real codecs in sequence", async () => {
    const operations = codecOperations(codecs.values());
    const ids = ["encode:base64", "encode:hex", "decode:hex", "decode:base64"];
    const steps = ids.map((id) => {
      const op = operations.find((item) => item.id === id);
      assert.ok(op);
      return op;
    });
    const input = Uint8Array.from({ length: 256 }, (_, i) => i);
    assert.deepEqual(await runPipeline(input, steps), input);
  });

  it("formats and minifies JSON including nested objects and Unicode", async () => {
    const input = { x: [1, { name: "🌏" }], truth: false };
    const formatted = await runPipeline(encoder.encode(JSON.stringify(input)), [
      builtin("json-format"),
    ]);
    assert.equal(decoder.decode(formatted), JSON.stringify(input, null, 2));
    const minified = await runPipeline(formatted, [builtin("json-minify")]);
    assert.equal(decoder.decode(minified), JSON.stringify(input));
  });

  for (const id of ["sha-256", "sha-384", "sha-512"]) {
    it(`matches independent Node crypto output for ${id}`, async () => {
      const input = Uint8Array.of(0, 255, 128, 65);
      const expected = createHash(id.replace("-", ""))
        .update(input)
        .digest("hex");
      assert.equal(
        decoder.decode(await runPipeline(input, [builtin(id)])),
        expected,
      );
    });
  }

  it("reports missing Web Crypto without silently producing an incorrect digest", async () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, "crypto");
    Object.defineProperty(globalThis, "crypto", {
      configurable: true,
      value: undefined,
    });
    try {
      await assert.rejects(
        runPipeline(encoder.encode("abc"), [builtin("sha-256")]),
        /secure context/,
      );
    } finally {
      if (previous) Object.defineProperty(globalThis, "crypto", previous);
      else Reflect.deleteProperty(globalThis, "crypto");
    }
  });

  it("copies the input before mutating operations", async () => {
    const input = Uint8Array.of(1, 2, 3);
    const operation: Operation = {
      id: "mutate",
      name: "Mutate",
      category: "Test",
      run(bytes) {
        bytes[0] = 255;
        return bytes;
      },
    };
    assert.deepEqual(
      await runPipeline(input, [operation]),
      Uint8Array.of(255, 2, 3),
    );
    assert.deepEqual(input, Uint8Array.of(1, 2, 3));
    const result = await runPipeline(input, []);
    assert.deepEqual(result, input);
    assert.notEqual(result, input);
  });
});

describe("pipeline failures and limits", () => {
  const grow: Operation = {
    id: "grow",
    name: "Grow",
    category: "Test",
    run: () => new Uint8Array(MAX_INPUT_BYTES + 1),
  };

  it("rejects input larger than the configured limit", async () => {
    await assert.rejects(
      runPipeline(new Uint8Array(MAX_INPUT_BYTES + 1), []),
      /Input exceeds/,
    );
  });

  it("accepts exactly the input limit", async () => {
    assert.equal(
      (await runPipeline(new Uint8Array(MAX_INPUT_BYTES), [])).byteLength,
      MAX_INPUT_BYTES,
    );
  });

  it("rejects too many operations and accepts the boundary", async () => {
    const steps = Array.from({ length: MAX_STEPS + 1 }, () =>
      builtin("reverse-bytes"),
    );
    await assert.rejects(
      runPipeline(Uint8Array.of(1), steps),
      /Maximum 20 operations/,
    );
    assert.deepEqual(
      await runPipeline(Uint8Array.of(1), steps.slice(1)),
      Uint8Array.of(1),
    );
  });

  it("rejects excessively expanded intermediate output", async () => {
    const oversized: Operation = {
      ...grow,
      run: () => new Uint8Array(MAX_STAGE_BYTES + 1),
    };
    await assert.rejects(
      runPipeline(Uint8Array.of(1), [oversized]),
      /Intermediate output exceeds/,
    );
  });

  it("rejects expansion-heavy encoding at the appropriate pipeline step", async () => {
    const op = codecOperations(codecs.values()).find(
      (item) => item.id === "encode:binary",
    );
    assert.ok(op);
    await assert.rejects(
      runPipeline(Uint8Array.of(1), [grow, op]),
      /Step 2.*1 MiB/,
    );
  });

  it("rejects JSON formatting after expansion", async () => {
    await assert.rejects(
      runPipeline(Uint8Array.of(1), [grow, builtin("json-format")]),
      /Step 2.*1 MiB/,
    );
  });

  it("reports errors thrown as non-Error values", async () => {
    const operation: Operation = {
      id: "fail",
      name: "Fail",
      category: "Test",
      // Reject with a primitive deliberately to cover untyped third-party failures.
      run: () => Promise.reject("raw failure"),
    };
    await assert.rejects(
      runPipeline(Uint8Array.of(1), [operation]),
      /Step 1 \(Fail\): raw failure/,
    );
  });

  it("does not continue after a failing operation", async () => {
    let invoked = false;
    const sentinel: Operation = {
      id: "sentinel",
      name: "Sentinel",
      category: "Test",
      run(bytes) {
        invoked = true;
        return bytes;
      },
    };
    await assert.rejects(
      runPipeline(encoder.encode("{"), [builtin("json-format"), sentinel]),
      /Step 1/,
    );
    assert.equal(invoked, false);
  });
});

describe("output preview", () => {
  it("formats ordinary Unicode and allowed control characters as UTF-8", () => {
    const text = "Hello 🌏\n\t\r";
    assert.deepEqual(previewBytes(encoder.encode(text)), {
      text,
      format: "UTF-8",
      truncated: false,
    });
  });

  it("does not misclassify a multibyte code point cut at the preview boundary", () => {
    assert.deepEqual(previewBytes(encoder.encode("A🌏B"), 3), {
      text: "A",
      format: "UTF-8",
      truncated: true,
    });
  });

  it("classifies NUL, DEL, and malformed UTF-8 as hexadecimal", () => {
    for (const bytes of [
      Uint8Array.of(0, 65),
      Uint8Array.of(127),
      Uint8Array.of(255),
    ]) {
      assert.equal(previewBytes(bytes).format, "Hexadecimal");
    }
  });

  it("reports truncated hexadecimal preview and pads correctly", () => {
    assert.deepEqual(previewBytes(Uint8Array.of(255, 1, 2), 2), {
      text: "ff 01",
      format: "Hexadecimal",
      truncated: true,
    });
    assert.equal(toHex(Uint8Array.of(0, 1, 16, 255)), "000110ff");
  });

  it("handles empty output", () => {
    assert.deepEqual(previewBytes(new Uint8Array()), {
      text: "",
      format: "UTF-8",
      truncated: false,
    });
  });
});
