import { useEffect, useMemo, useRef, useState } from 'react';
import { inspectArchive } from '../archives/inspectArchive';
import { formatBytes } from '../archives/metadata';
import type { ArchiveReport } from '../archives/types';
import { downloadFile } from '../utils/files';
import './ArchiveInspector.css';

const PAGE_SIZE = 100;

export default function ArchiveInspector() {
  const picker = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [report, setReport] = useState<ArchiveReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [page, setPage] = useState(0);

  useEffect(() => () => { controller.current?.abort(); }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return report?.entries.filter(entry =>
      (!flaggedOnly || entry.flags.length > 0) &&
      (!needle || entry.path.toLowerCase().includes(needle)),
    ) ?? [];
  }, [report, query, flaggedOnly]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  async function open(file: File) {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setReport(null);
    setError('');
    setBusy(true);
    setQuery('');
    setFlaggedOnly(false);
    setPage(0);
    try {
      setReport(await inspectArchive(file, abort.signal));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Archive inspection failed.');
    } finally {
      controller.current = null;
      setBusy(false);
    }
  }

  const flaggedCount = report?.entries.filter(entry => entry.flags.length > 0).length ?? 0;

  return (
    <main className="workspace tool-workspace archive-workspace">
      <header className="app-header">
        <div>
          <h1>Archive Inspector</h1>
          <p>Inspect archive entries without extracting files to disk.</p>
        </div>
        <div className="editor-actions">
          <button className="button" disabled={busy} onClick={() => picker.current?.click()}>Open archive</button>
          {busy && <button className="button" onClick={() => controller.current?.abort()}>Cancel</button>}
          <button className="button button-primary" disabled={!report || busy} onClick={() => {
            if (report) downloadFile(JSON.stringify(report, null, 2), 'archive-report.json', 'application/json');
          }}>Save report</button>
          <input ref={picker} hidden type="file" onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void open(file);
          }} />
        </div>
      </header>

      {busy && <p role="status">Reading archive metadata…</p>}
      {error && <p className="status-error" role="alert">{error}</p>}
      {!report && !busy && (
        <div className="tool-empty">Open a ZIP, TAR, RAR, 7z or compressed TAR archive. Maximum file size: 64 MiB.</div>
      )}
      {report && (
        <>
          <section className="editor">
            <header className="editor-header">
              <strong className="archive-filename"><bdi>{report.name}</bdi></strong>
              <span className="tool-muted">{report.formatHint}</span>
            </header>
            <dl className="metadata-grid">
              <div><dt>Archive size</dt><dd>{formatBytes(report.archiveBytes)}</dd></div>
              <div><dt>Entries listed</dt><dd>{report.entries.length.toLocaleString()}</dd></div>
              <div><dt>Reported file sizes</dt><dd>{formatBytes(report.reportedFileBytes)}{report.unknownSizes > 0 ? ' + unknown' : ''}</dd></div>
              <div><dt>Encryption</dt><dd>{report.encrypted === null ? 'Unknown' : report.encrypted ? 'Detected' : 'Not reported'}</dd></div>
              <div><dt>Flagged entries</dt><dd>{flaggedCount.toLocaleString()}</dd></div>
            </dl>
            {report.limitReached && <p className="inspection-note status-error" role="alert">{report.limitReached} Listing is partial.</p>}
            {!report.entries.length && <p className="inspection-note">No readable entries were returned. The archive may be empty, unsupported or have encrypted headers.</p>}
            <p className="inspection-note">Metadata is reported by the archive reader and has not been integrity verified.</p>
          </section>

          <section className="editor">
            <header className="editor-header archive-controls">
              <label className="field">
                <span>Search paths</span>
                <input type="search" value={query} placeholder="e.g. .exe" onChange={event => { setQuery(event.target.value); setPage(0); }} />
              </label>
              <label className="archive-checkbox">
                <input type="checkbox" checked={flaggedOnly} onChange={event => { setFlaggedOnly(event.target.checked); setPage(0); }} /> Flagged only
              </label>
            </header>
            <div className="archive-table-wrap" tabIndex={0} aria-label="Archive entry listing">
              <table className="archive-table">
                <thead><tr><th scope="col">Path</th><th scope="col">Type</th><th scope="col">Size</th><th scope="col">Modified (UTC)</th><th scope="col">Flags</th></tr></thead>
                <tbody>
                  {filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(entry => (
                    <tr key={entry.index}>
                      <td><bdi>{entry.path}</bdi></td>
                      <td>{entry.type}</td>
                      <td>{entry.size === null ? 'Unknown' : formatBytes(entry.size)}</td>
                      <td>{entry.modified ?? 'Unknown'}</td>
                      <td>{entry.flags.length ? <span className="status-error">{entry.flags.join('; ')}</span> : 'None'}</td>
                    </tr>
                  ))}
                  {!filtered.length && <tr><td colSpan={5}>No matching entries.</td></tr>}
                </tbody>
              </table>
            </div>
            <footer className="editor-footer archive-pagination">
              <span>{filtered.length.toLocaleString()} matching entries · Page {page + 1} of {pageCount}</span>
              <div className="editor-actions">
                <button className="button" disabled={page === 0} onClick={() => setPage(current => current - 1)}>Previous</button>
                <button className="button" disabled={page + 1 >= pageCount} onClick={() => setPage(current => current + 1)}>Next</button>
              </div>
            </footer>
          </section>
        </>
      )}
    </main>
  );
}
