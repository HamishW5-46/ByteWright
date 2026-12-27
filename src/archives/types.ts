export const MAX_ARCHIVE_BYTES = 64 * 1024 * 1024;
export const MAX_ENTRIES = 5000;
export const MAX_REPORTED_BYTES = 512 * 1024 * 1024;
export const TIMEOUT_MS = 30_000;

export interface ArchiveEntry {
  index: number;
  path: string;
  type: string;
  size: number | null;
  modified: string | null;
  flags: string[];
}

export interface ArchiveReport {
  name: string;
  formatHint: string;
  archiveBytes: number;
  reportedFileBytes: number;
  unknownSizes: number;
  encrypted: boolean | null;
  entries: ArchiveEntry[];
  limitReached: string | null;
}

export type ArchiveResponse =
  | { ok: true; report: ArchiveReport }
  | { ok: false; error: string };
