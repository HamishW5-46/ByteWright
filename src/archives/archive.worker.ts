import { ArchiveReader, libarchiveWasm } from "libarchive-wasm";
import wasmUrl from "libarchive-wasm/dist/libarchive.wasm?url";
import { archiveFormatHint, entryFlags, safeDate, safeSize } from "./metadata";
import {
  MAX_ARCHIVE_BYTES,
  MAX_ENTRIES,
  MAX_REPORTED_BYTES,
  type ArchiveEntry,
  type ArchiveReport,
  type ArchiveResponse,
} from "./types";

// A small local interface avoids mixing DOM and WebWorker ambient declarations.
const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<File>) => void) | null;
  postMessage(message: ArchiveResponse): void;
};

function getEncryptionStatus(reader: ArchiveReader): boolean | null {
  try {
    return reader.hasEncryptedData();
  } catch {
    return null;
  }
}

async function inspect(file: File): Promise<ArchiveReport> {
  if (file.size === 0 || file.size > MAX_ARCHIVE_BYTES) {
    throw new Error("Archive must be non-empty and at most 64 MiB.");
  }
  const data = await file.arrayBuffer();
  const formatHint = archiveFormatHint(
    new Uint8Array(data, 0, Math.min(data.byteLength, 512)),
  );
  const module = await libarchiveWasm({ locateFile: () => wasmUrl });
  const reader = new ArchiveReader(module, new Int8Array(data));
  const entries: ArchiveEntry[] = [];
  let reportedFileBytes = 0;
  let unknownSizes = 0;
  let limitReached: string | null = null;

  try {
    while (true) {
      const entry = reader.nextEntry();
      if (!entry) break;

      if (entries.length >= MAX_ENTRIES) {
        limitReached = "Maximum 5,000 entries reached.";
        break;
      }

      const path = entry.getPathname() || "(unnamed entry)";
      if (path.length > 4096) {
        limitReached = "An entry path exceeded 4,096 code units.";
        break;
      }

      const type = entry.getFiletype();
      const size = safeSize(entry.getSize());
      const linkTarget =
        entry.getSymlinkTarget() || entry.getHardlinkTarget() || null;
      const flags = entryFlags(path, type, linkTarget);

      entries.push({
        index: entries.length,
        path,
        type,
        size,
        modified: safeDate(entry.getModificationTime()),
        flags,
      });

      if (type === "File") {
        if (size === null) unknownSizes++;
        else reportedFileBytes += size;
      }

      if (reportedFileBytes > MAX_REPORTED_BYTES) {
        limitReached =
          "Reported file sizes exceeded 512 MiB; stopped before skipping this entry.";
        break;
      }

      // Skip payload; do not call readData() or extract to disk.
      // Compressed or solid archives may still require decompression to advance.
      entry.free();
    }

    return {
      name: file.name,
      formatHint,
      archiveBytes: file.size,
      reportedFileBytes,
      unknownSizes,
      encrypted: getEncryptionStatus(reader),
      entries,
      limitReached,
    };
  } finally {
    reader.free();
  }
}

scope.onmessage = (event) => {
  void inspect(event.data).then(
    (report) => scope.postMessage({ ok: true, report }),
    (error) =>
      scope.postMessage({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      }),
  );
};
