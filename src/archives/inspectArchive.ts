import { MAX_ARCHIVE_BYTES, TIMEOUT_MS, type ArchiveReport, type ArchiveResponse } from './types';

export async function inspectArchive(file: File, signal?: AbortSignal): Promise<ArchiveReport> {
  if (file.size === 0 || file.size > MAX_ARCHIVE_BYTES) {
    throw new Error('Archive must be non-empty and at most 64 MiB.');
  }
  if (signal?.aborted) throw new DOMException('Inspection cancelled.', 'AbortError');

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' });

    function cleanup() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      worker.terminate();
    }

    function cancel() {
      cleanup();
      reject(new DOMException('Inspection cancelled.', 'AbortError'));
    }

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Inspection timed out after 30 seconds.'));
    }, TIMEOUT_MS);

    worker.onmessage = (event: MessageEvent<ArchiveResponse>) => {
      cleanup();
      if (event.data.ok) resolve(event.data.report);
      else reject(new Error(event.data.error));
    };
    worker.onerror = event => {
      cleanup();
      reject(new Error(event.message || 'Unable to start archive worker.'));
    };
    worker.onmessageerror = () => {
      cleanup();
      reject(new Error('Unable to read archive worker response.'));
    };
    signal?.addEventListener('abort', cancel, { once: true });
    try { worker.postMessage(file); }
    catch (error) { cleanup(); reject(error); }
  });
}
