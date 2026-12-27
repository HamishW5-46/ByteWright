import { useRef, useState } from 'react';
import { inspectBytes, INSPECTION_LIMIT, type Inspection } from '../inspection/inspect';
import { downloadFile } from '../utils/files';

interface FileReport {
  name: string;
  size: number;
  mime: string;
  inspection: Inspection;
}

export default function FileInspector() {
  const picker = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<FileReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useState<'strings' | 'hex'>('strings');

  async function inspect(file: File) {
    setBusy(true);
    setError('');
    setReport(null);
    try {
      const bytes = new Uint8Array(await file.slice(0, INSPECTION_LIMIT).arrayBuffer());
      setReport({ name: file.name, size: file.size, mime: file.type || 'Unknown', inspection: inspectBytes(bytes) });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect file');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="workspace tool-workspace">
      <header className="app-header">
        <div><h1>File Inspector</h1><p>Identify and inspect file bytes without executing them.</p></div>
        <div className="editor-actions">
          <button className="button" disabled={busy} onClick={() => picker.current?.click()}>Open file</button>
          <button className="button" disabled={!report || busy} onClick={() => {
            if (report) downloadFile(JSON.stringify(report, null, 2), 'inspection.json', 'application/json');
          }}>Save report</button>
          <input hidden type="file" ref={picker} onChange={event => {
            const value = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (value) void inspect(value);
          }} />
        </div>
      </header>
      {error && <p className="status-error" role="alert">{error}</p>}
      {busy && <p role="status">Inspecting file…</p>}
      {!report && !busy && <div className="tool-empty">Select a file to inspect its signature, metadata and readable content.</div>}
      {report && (
        <>
          <section className="editor">
            <header className="editor-header"><strong>{report.name}</strong><span className="tool-muted">{report.size.toLocaleString()} bytes</span></header>
            <dl className="metadata-grid">
              {Object.entries({
                'Signature-based format': report.inspection.format,
                'Browser MIME hint': report.mime,
                'Bytes inspected': report.inspection.inspectedBytes.toLocaleString(),
                ...report.inspection.details,
              }).map(([key, value]) => (
                <div key={key}><dt>{key}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            {report.size > report.inspection.inspectedBytes && <p className="inspection-note">Only the first 1 MiB was inspected.</p>}
          </section>
          <section className="editor">
            <header className="editor-header">
              <div className="editor-actions" role="group" aria-label="Inspection view">
                <button className="button" aria-pressed={view === 'strings'} onClick={() => setView('strings')}>ASCII strings</button>
                <button className="button" aria-pressed={view === 'hex'} onClick={() => setView('hex')}>Hex preview</button>
              </div>
              <span className="tool-muted">
                {view === 'strings'
                  ? `${report.inspection.strings.length} matches${report.inspection.stringsTruncated ? ' (limited)' : ''}`
                  : 'First 512 bytes'}
              </span>
            </header>
            <pre className="inspection-output" tabIndex={0}>
              {view === 'strings'
                ? report.inspection.strings.map(match => `0x${match.offset.toString(16).padStart(8, '0')}  ${match.text}`).join('\n') || 'No printable ASCII strings found.'
                : report.inspection.hex || 'Empty file'}
            </pre>
            {view === 'strings' && <footer className="editor-footer">Minimum: 4 printable ASCII bytes · individual strings limited to 512 bytes</footer>}
          </section>
        </>
      )}
    </main>
  );
}
