import { useMemo, useRef, useState } from "react";
import { codecs } from "../codecs/registry";
import { convertBytes, decodeInput } from "../utils/convert";
import { readFileBytes, readFileText, downloadFile } from "../utils/files";

interface RawFile {
  name: string;
  type: string;
  bytes: Uint8Array;
}

export default function Converter() {
  // Conversion state
  const [input, setInput] = useState("");
  const [source, setSource] = useState("utf8");
  const [destination, setDestination] = useState("base64");

  // File state
  const [rawFile, setRawFile] = useState<RawFile | null>(null);
  const [loading, setLoading] = useState(false);

  // Status state
  const [feedback, setFeedback] = useState("");
  const [fileError, setFileError] = useState("");

  // File input references
  const textFileRef = useRef<HTMLInputElement>(null);
  const rawFileRef = useRef<HTMLInputElement>(null);

  const options = Array.from(codecs.values());

  // Decode input into bytes
  const decoded = useMemo(() => {
    try {
      return {
        bytes: rawFile ? rawFile.bytes : decodeInput(input, source),
        error: null,
      };
    } catch (error) {
      return {
        bytes: null,
        error: error instanceof Error ? error.message : "Decoding failed",
      };
    }
  }, [input, source, rawFile]);

  // Encode bytes into the destination format
  const { result, error } = useMemo(() => {
    if (!decoded.bytes) {
      return {
        result: null,
        error: decoded.error,
      };
    }

    try {
      return {
        result: convertBytes(decoded.bytes, destination),
        error: null,
      };
    } catch (error) {
      return {
        result: null,
        error: error instanceof Error ? error.message : "Encoding failed",
      };
    }
  }, [decoded, destination]);

  // Input handling
  function updateInput(value: string) {
    setInput(value);
    setFeedback("");
    setFileError("");
  }

  function clearInput() {
    setInput("");
    setRawFile(null);
    setFeedback("");
    setFileError("");
  }

  function swap() {
    if (!result || rawFile) return;

    setInput(result.output);
    setSource(destination);
    setDestination(source);
    setFeedback("");
    setFileError("");
  }

  // Clipboard handling
  async function copyOutput() {
    if (!result) return;

    try {
      await navigator.clipboard.writeText(result.output);
      setFeedback("Output copied to clipboard");
      setFileError("");
    } catch {
      setFileError("Unable to access clipboard");
    }
  }

  // File import
  async function openFile(file: File, mode: "text" | "binary") {
    setLoading(true);
    setFileError("");
    setFeedback("");

    try {
      if (mode === "binary") {
        const bytes = await readFileBytes(file);

        setRawFile({
          name: file.name,
          type: file.type,
          bytes,
        });

        setInput("");
      } else {
        const text = await readFileText(file);

        setRawFile(null);
        setInput(text);
      }

      setFeedback(`Loaded ${file.name}`);
    } catch (error) {
      setFileError(
        error instanceof Error ? error.message : "Unable to read file",
      );
    } finally {
      setLoading(false);
    }
  }

  // File export
  function exportOutput() {
    if (!result) return;

    downloadFile(
      result.output,
      `output-${destination}.txt`,
      "text/plain;charset=utf-8",
    );
  }

  function exportRawBytes() {
    if (!decoded.bytes) return;

    downloadFile(
      decoded.bytes,
      rawFile?.name ?? "decoded.bin",
      rawFile?.type || "application/octet-stream",
    );
  }

  return (
    <main className="workspace">
      {/* Application header */}
      <header className="app-header">
        <div>
          <h1>Codec Toolbox</h1>
          <p>Data encoding and decoding</p>
        </div>

        <span className="privacy-indicator">
          <span className="status-dot" />
          Local processing
        </span>
      </header>

      {/* Conversion toolbar */}
      <section className="toolbar" aria-label="Conversion options">
        <label className="field">
          <span>Source format</span>

          <select
            value={rawFile ? "__raw__" : source}
            disabled={!!rawFile || loading}
            onChange={(event) => {
              setSource(event.target.value);
              setFeedback("");
              setFileError("");
            }}
          >
            {rawFile && <option value="__raw__">Raw binary file</option>}

            {options.map((codec) => (
              <option key={codec.id} value={codec.id}>
                {codec.name}
              </option>
            ))}
          </select>
        </label>

        <button
          className="button swap-button"
          onClick={swap}
          disabled={!result || !!rawFile || loading}
          aria-label="Swap input and output formats"
        >
          ⇄
        </button>

        <label className="field">
          <span>Destination format</span>

          <select
            value={destination}
            onChange={(event) => {
              setDestination(event.target.value);
              setFeedback("");
              setFileError("");
            }}
          >
            {options.map((codec) => (
              <option key={codec.id} value={codec.id}>
                {codec.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      {/* Editor workspace */}
      <section className="editor-grid">
        {/* Input editor */}
        <div className="editor">
          <header className="editor-header">
            {rawFile ? (
              <span className="editor-title">Input</span>
            ) : (
              <label htmlFor="input">Input</label>
            )}

            <div className="editor-actions">
              <button
                className="button"
                disabled={loading}
                onClick={() => textFileRef.current?.click()}
              >
                Import text
              </button>

              <button
                className="button"
                disabled={loading}
                onClick={() => rawFileRef.current?.click()}
              >
                Open file
              </button>

              <button
                className="button"
                disabled={loading || (!input && !rawFile)}
                onClick={clearInput}
              >
                Clear
              </button>
            </div>

            {/* Hidden text file picker */}
            <input
              ref={textFileRef}
              type="file"
              hidden
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";

                if (file) void openFile(file, "text");
              }}
            />

            {/* Hidden binary file picker */}
            <input
              ref={rawFileRef}
              type="file"
              hidden
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";

                if (file) void openFile(file, "binary");
              }}
            />
          </header>

          {/* File preview or text input */}
          {rawFile ? (
            <div className="file-preview">
              <div className="file-icon" aria-hidden="true">
                ▤
              </div>

              <strong>{rawFile.name}</strong>

              <span>{rawFile.bytes.byteLength.toLocaleString()} bytes</span>

              <span>{rawFile.type || "Unknown file type"}</span>

              <span className="file-badge">Raw binary input</span>
            </div>
          ) : (
            <textarea
              id="input"
              value={input}
              onChange={(event) => updateInput(event.target.value)}
              placeholder="Enter or paste data..."
              readOnly={loading}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
            />
          )}

          <footer className="editor-footer">
            {rawFile
              ? `${rawFile.bytes.byteLength.toLocaleString()} bytes`
              : `${input.length.toLocaleString()} code units`}
          </footer>
        </div>

        {/* Output editor */}
        <div className="editor">
          <header className="editor-header">
            <label htmlFor="output">Output</label>

            <div className="editor-actions">
              <button
                className="button"
                onClick={exportRawBytes}
                disabled={!decoded.bytes || (!input && !rawFile) || loading}
              >
                Raw bytes
              </button>

              <button
                className="button"
                onClick={exportOutput}
                disabled={!result?.output || loading}
              >
                Save output
              </button>

              <button
                className="button button-primary"
                onClick={copyOutput}
                disabled={!result?.output || loading}
              >
                Copy
              </button>
            </div>
          </header>

          <textarea
            id="output"
            value={result?.output ?? ""}
            placeholder="Converted data will appear here..."
            readOnly
            spellCheck={false}
          />

          <footer className="editor-footer">
            {(result?.output.length ?? 0).toLocaleString()} code units
          </footer>
        </div>
      </section>

      {/* Status bar */}
      <footer className="status-bar">
        {fileError || error ? (
          <span className="status-error" role="alert">
            {fileError || error}
          </span>
        ) : (
          <span className="status-success" role="status">
            {loading
              ? "Reading file..."
              : feedback ||
                (input || rawFile ? "Conversion successful" : "Ready")}
          </span>
        )}

        <span>{(decoded.bytes?.byteLength ?? 0).toLocaleString()} bytes</span>
      </footer>
    </main>
  );
}
