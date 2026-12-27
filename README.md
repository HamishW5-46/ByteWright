# ByteWright

**Craft. Transform. Inspect.**

ByteWright is a privacy-first, browser-based developer toolkit for data conversion, transformation pipelines, binary analysis and archive inspection.

It is designed to run locally or on a static web host. Files and input data are processed in the browser rather than uploaded to an analysis server.

## Features

### Converter

- Convert between UTF-8 (strict and lossy), Base64, binary and hexadecimal.
- Import UTF-8 text files or open arbitrary files as raw bytes.
- Convert in real time, swap source and destination formats, and copy or download output.
- Export decoded bytes directly to reconstruct original files without requiring a textual destination format.

### Transformations

Build an ordered sequence of operations that passes bytes from one step to the next.

- Encode and decode using the registered codecs.
- Generate SHA-256, SHA-384 and SHA-512 hashes.
- Format or minify JSON.
- Reverse bytes.
- Reorder or remove operations, preview results and download the resulting bytes.

### File Inspector

- Identify common file formats from binary signatures, including Windows PE, ELF, WebAssembly, PNG, JPEG, PDF, ZIP and Gzip.
- Inspect basic executable header metadata and detect the presence of a CLR directory.
- Extract printable ASCII strings with their byte offsets.
- View a hexadecimal preview and export inspection reports as JSON.

### Archive Inspector

Inspect ZIP, TAR, RAR4, RAR5, 7z and supported compressed TAR archives using WebAssembly.

- Browse, search and filter archive entries.
- View reported file sizes, entry types and modification timestamps.
- Report available encryption information.
- Flag potentially unsafe paths, symbolic links and special entries.
- Export metadata as JSON.

Archive inspection uses a dedicated, cancellable Web Worker. It does not extract files to disk or execute archive contents.

## Getting started

### Requirements

- A recent Node.js LTS release compatible with the project's Vite and Vitest versions.
- npm.
- A modern browser with WebAssembly and Web Worker support.

### Development

```sh
git clone https://github.com/HamishW5-46/ByteWright.git
cd ByteWright
npm ci
npm run dev
```

Open the local URL displayed by Vite, normally `http://localhost:5173`.

### Production build

```sh
npm run build
npm run preview
```

The production build is generated in `dist/` and can be deployed to a static web server. HTTPS or localhost is needed for browser features such as Web Crypto and clipboard access.

## Project structure

```text
src/
├── archives/       # Archive metadata, worker and client
├── codecs/         # Byte representation codecs and registry
├── components/     # React workspaces
├── inspection/     # File signatures and binary inspection
├── operations/     # Transformation operations and pipelines
├── utils/          # Conversion and file utilities
└── App.tsx        # Workspace navigation
tests/             # Unit tests
```

ByteWright is built with TypeScript, React and Vite. Archive inspection is powered by [libarchive-wasm](https://github.com/ofk/libarchive-wasm), and hashing uses the browser's Web Crypto API.

## Testing and quality

```sh
npm run lint
npm test
npm run test:coverage
```

The test suite covers byte-preserving codec conversions, malformed input, strict and lossy Unicode handling, executable headers, file signatures, archive metadata, transformation ordering, SHA hashes and processing limits.

Unit coverage does not represent full browser, UI or WebAssembly integration coverage.

## Privacy and limitations

ByteWright does not require a backend for its implemented processing features. Be mindful of the environment in which it runs: a hosting provider may still log requests for application assets, and browser extensions may have access to page data.

- Lossy UTF-8 replaces invalid byte sequences and cannot be used for byte-perfect reconstruction.
- The converter reads files into memory; very large inputs may be expensive to process.
- Transformation pipelines accept up to 1 MiB of input, 20 operations and 8 MiB of intermediate output. Some operations impose additional limits.
- File inspection examines the first 1 MiB, with a 512-byte hexadecimal preview and a maximum of 500 extracted strings.
- Archive inspection accepts up to 64 MiB of input and lists up to 5,000 entries, with a 30-second processing timeout and a 512 MiB threshold for reported regular-file sizes. These limits are not a hard memory sandbox.
- Archive metadata and file signatures are indicative, not integrity verification or malware detection. Encrypted, malformed or unsupported archives may yield incomplete results.
- Compressed or solid archives may require partial decompression to reach subsequent entries even when only listing metadata.

## Roadmap

Potential future work includes:

- Additional character encodings, data representations and transformation operations.
- Compression, decompression, checksums and encryption.
- Archive entry extraction and embedded resource inspection.
- Larger-file support, streaming and additional worker-based processing.
- WebAssembly disassembly and optional local decompilation engines.
- Offline installation and browser integration tests.

## Contributing

Bug reports and feature suggestions are welcome through [GitHub Issues](https://github.com/HamishW5-46/ByteWright/issues).

Keep processing local where practical, avoid unnecessary dependencies, and include tests for new codecs, operations and binary parsers. Do not commit generated coverage reports, build outputs, sensitive input data or test files that you do not have permission to distribute.
