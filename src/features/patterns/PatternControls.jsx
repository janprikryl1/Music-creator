import { useState } from 'react';
import store from '../../core/store.js';
import * as P from '../../core/project.js';
import { Select } from '../../ui/controls.jsx';
import { useProject } from '../../ui/hooks.js';
import { toast } from '../../ui/toast.jsx';

export const tooManyPatterns = () => toast('Maximální počet patternů je ' + P.LIMITS.patterns, 'err');

export default function PatternControls() {
  const p = useProject();
  const pat = P.pattern(p);
  const [scale, setScale] = useState('moll');

  const setLen = (len) => {
    if (len < pat.len && P.hasContentFrom(p, pat, len) &&
        !confirm('Zkrácením na ' + len + ' kroků se smažou kroky a noty za koncem patternu. Pokračovat?')) return;
    store.update((prj) => P.setPatternLen(prj, pat, len));
  };

  return (
    <div className="group patgroup">
      <Select
        title="Aktivní pattern"
        options={p.patterns.map((x) => ({ value: x.id, label: x.name }))}
        value={p.cur.pattern}
        onChange={(id) => store.update((prj) => { prj.cur.pattern = id; }, { save: false })}
      />
      <button className="btn ghost" title="Nový pattern"
        onClick={() => { if (!store.update((prj) => P.addPattern(prj))) tooManyPatterns(); }}>+</button>
      <button className="btn ghost" title="Duplikovat"
        onClick={() => { if (!store.update((prj) => P.clonePattern(prj))) tooManyPatterns(); }}>⧉</button>
      <button className="btn ghost" title="Vymazat"
        onClick={() => { if (confirm('Vymazat obsah patternu?')) store.update((prj) => P.clearPattern(prj)); }}>∅</button>
      <Select title="Délka patternu" options={P.PAT_LENS.map(String)} value={String(pat.len)} onChange={(v) => setLen(+v)} />
      <Select title="Stupnice pro generátor" options={Object.keys(P.SCALES)} value={scale} onChange={setScale} />
      <button className="btn accent" title="Vygenerovat pattern"
        onClick={() => {
          store.update((prj) => P.randomize(prj, P.pattern(prj), { scale }));
          toast('Pattern vygenerován');
        }}>⚂ Generuj</button>
    </div>
  );
}
