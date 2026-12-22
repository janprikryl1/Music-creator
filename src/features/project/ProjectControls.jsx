import { useEffect, useRef, useState } from 'react';
import store from '../../core/store.js';
import * as P from '../../core/project.js';
import { useNativeChange, useProject } from '../../ui/hooks.js';
import { loadProject, openFile, renderWav, saveToFile } from './projectActions.js';

export default function ProjectControls({ onHelp }) {
  const p = useProject();
  const nameRef = useRef(null);
  const fileRef = useRef(null);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    const el = nameRef.current;
    if (el && document.activeElement !== el) el.value = p.name;
  });
  useNativeChange(nameRef, () => {
    const el = nameRef.current;
    store.update((prj) => { prj.name = el.value.trim().slice(0, 80) || 'Projekt'; });
    el.value = store.project.name;
  });

  const onWav = async () => {
    setRendering(true);
    await renderWav();
    setRendering(false);
  };

  return (
    <div className="group right">
      <input ref={nameRef} className="projname" type="text" maxLength={80} spellCheck={false}
        title="Název projektu" defaultValue={p.name} />
      <button className="btn ghost" onClick={() => {
        if (confirm('Založit nový prázdný projekt? Neuložené změny se ztratí.')) loadProject(P.newProject());
      }}>Nový</button>
      <button className="btn ghost" onClick={() => {
        if (confirm('Načíst ukázkový projekt? Neuložené změny se ztratí.')) loadProject(P.demoProject());
      }}>Demo</button>
      <button className="btn ghost" onClick={() => fileRef.current.click()}>Otevřít</button>
      <button className="btn ghost" onClick={saveToFile}>Uložit</button>
      <button className="btn" disabled={rendering} onClick={onWav}>{rendering ? 'Renderuji…' : 'Export WAV'}</button>
      <button className="btn ghost" title="Nápověda" onClick={onHelp}>?</button>
      <input ref={fileRef} type="file" accept=".json,application/json" hidden
        onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; openFile(f); }} />
    </div>
  );
}
