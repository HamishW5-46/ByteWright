import { useRef, useState } from 'react';
import { codecs } from '../codecs/registry';
import { downloadFile } from '../utils/files';
import {
  builtinOperations, codecOperations, MAX_INPUT_BYTES, MAX_STEPS,
  previewBytes, runPipeline,
} from '../operations/pipeline';

const operations = [...codecOperations(codecs.values()), ...builtinOperations];
const byId = new Map(operations.map(operation => [operation.id, operation]));
const categories = Array.from(new Set(operations.map(operation => operation.category)));

interface Step {
  key: number;
  id: string;
}

export default function Transformations() {
  const [input, setInput] = useState('');
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [selected, setSelected] = useState(operations[0]?.id ?? '');
  const [steps, setSteps] = useState<Step[]>([]);
  const [result, setResult] = useState<Uint8Array | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);

  function invalidate() {
    setResult(null);
    setError('');
  }

  function addStep() {
    if (!byId.has(selected) || steps.length >= MAX_STEPS) return;
    const key = nextKey.current++;
    setSteps(current => [...current, { key, id: selected }]);
    invalidate();
  }

  function moveStep(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    setSteps(current => {
      const copy = [...current];
      [copy[index], copy[target]] = [copy[target]!, copy[index]!];
      return copy;
    });
    invalidate();
  }

  async function openFile(value: File) {
    invalidate();
    setBusy(true);
    try {
      if (value.size > MAX_INPUT_BYTES) throw new Error('Files are limited to 1 MiB in this workspace.');
      const bytes = new Uint8Array(await value.arrayBuffer());
      setFile({ name: value.name, bytes });
      setInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read file');
    } finally {
      setBusy(false);
    }
  }

  async function run() {
    invalidate();
    setBusy(true);
    try {
      const bytes = file?.bytes ?? new TextEncoder().encode(input);
      const queue = steps.map(step => {
        const operation = byId.get(step.id);
        if (!operation) throw new Error('Unknown operation');
        return operation;
      });
      setResult(await runPipeline(bytes, queue));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transformation failed');
    } finally {
      setBusy(false);
    }
  }

  const preview = result ? previewBytes(result) : null;
  return (
    <main className="workspace tool-workspace">
      <header className="app-header">
        <div><h1>Transformations</h1><p>Apply operations in sequence to text or raw file bytes.</p></div>
      </header>

      <div className="pipeline-layout">
        <section className="editor">
          <header className="editor-header">
            <label htmlFor="pipeline-input">Input</label>
            <div className="editor-actions">
              <button className="button" disabled={busy} onClick={() => picker.current?.click()}>Open file</button>
              <button className="button" disabled={busy} onClick={() => { setFile(null); setInput(''); invalidate(); }}>Clear</button>
            </div>
            <input ref={picker} type="file" hidden onChange={event => {
              const value = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (value) void openFile(value);
            }} />
          </header>
          {file ? (
            <textarea id="pipeline-input" readOnly value={`${file.name}\n${file.bytes.byteLength.toLocaleString()} bytes (raw input)`} />
          ) : (
            <textarea id="pipeline-input" readOnly={busy} value={input} spellCheck={false}
              placeholder="Enter or paste data…" onChange={event => { setInput(event.target.value); invalidate(); }} />
          )}
        </section>

        <section className="editor recipe-panel" aria-label="Operation sequence">
          <header className="editor-header">
            <span className="editor-title">Operations</span>
            <button className="button" disabled={busy || !steps.length} onClick={() => { setSteps([]); invalidate(); }}>Clear</button>
          </header>
          <div className="recipe-controls">
            <label className="field">
              <span>Add operation</span>
              <select disabled={busy} value={selected} onChange={event => setSelected(event.target.value)}>
                {categories.map(category => (
                  <optgroup key={category} label={category}>
                    {operations.filter(operation => operation.category === category).map(operation => (
                      <option key={operation.id} value={operation.id}>{operation.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <button className="button" disabled={busy || steps.length >= MAX_STEPS} onClick={addStep}>Add operation</button>
            <ol className="recipe-list">
              {steps.map((step, index) => (
                <li key={step.key} className="recipe-step">
                  <span>{byId.get(step.id)?.name}</span>
                  <div className="step-actions">
                    <button className="button" disabled={busy || index === 0} aria-label={`Move step ${index+1} up`} onClick={() => moveStep(index, -1)}>↑</button>
                    <button className="button" disabled={busy || index === steps.length - 1} aria-label={`Move step ${index+1} down`} onClick={() => moveStep(index, 1)}>↓</button>
                    <button className="button" disabled={busy} aria-label={`Remove step ${index+1}`} onClick={() => {
                      setSteps(current => current.filter(item => item.key !== step.key)); invalidate();
                    }}>×</button>
                  </div>
                </li>
              ))}
            </ol>
            {!steps.length && <p className="tool-muted">Add operations to build a pipeline.</p>}
            <button className="button button-primary run-button" disabled={busy || !steps.length} onClick={() => void run()}>
              {busy ? 'Processing…' : 'Run pipeline'}
            </button>
          </div>
        </section>

        <section className="editor">
          <header className="editor-header">
            <label htmlFor="pipeline-output">Output</label>
            <div className="editor-actions">
              <button className="button" disabled={!result || busy} onClick={() => {
                if (result) downloadFile(result, 'pipeline-output.bin');
              }}>Save bytes</button>
              <button className="button button-primary" disabled={!preview || preview.truncated || busy} onClick={async () => {
                if (!preview) return;
                try { await navigator.clipboard.writeText(preview.text); setError(''); }
                catch { setError('Unable to access clipboard'); }
              }}>Copy preview</button>
            </div>
          </header>
          <textarea id="pipeline-output" readOnly spellCheck={false} value={preview?.text ?? ''} placeholder="Run your pipeline to see results." />
          <footer className="editor-footer">
            {result ? `${result.byteLength.toLocaleString()} bytes · ${preview?.format}${preview?.truncated ? ' (preview only)' : ''}` : 'No output'}
          </footer>
        </section>
      </div>

      <footer className="status-bar">
        {error ? <span className="status-error" role="alert">{error}</span>
          : <span role="status">{busy ? 'Processing…' : result ? 'Pipeline complete' : 'Ready'}</span>}
        <span>1 MiB input limit</span>
      </footer>
    </main>
  );
}
