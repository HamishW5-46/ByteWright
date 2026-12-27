import { describe, expect, it } from "vitest";
import { convert } from "../src/utils/convert";

describe("Conversion engine", () => {
  it("converts UTF-8 to Base64", () => {
    expect(convert("Hello", "utf8", "base64").output).toBe("SGVsbG8=");
  });

  it("converts Base64 to UTF-8", () => {
    expect(convert("SGVsbG8=", "base64", "utf8").output).toBe("Hello");
  });

  it("converts binary to hexadecimal", () => {
    expect(convert("01000001", "binary", "hex").output).toBe("41");
  });

  it("preserves Unicode characters", () => {
    const input = "Hello 🌏";

    const encoded = convert(input, "utf8", "base64").output;

    expect(convert(encoded, "base64", "utf8").output).toBe(input);
  });

  it("rejects invalid binary input", () => {
    expect(() => {
      convert("01234567", "binary", "utf8");
    }).toThrow();
  });

  it("rejects invalid UTF-8", () => {
    expect(() => {
      convert("ff", "hex", "utf8");
    }).toThrow();
  });
});
