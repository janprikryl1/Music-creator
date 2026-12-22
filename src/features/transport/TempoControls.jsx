import { useEffect, useRef } from 'react';
import store from '../../core/store.js';
import { Knob, clamp } from '../../ui/controls.jsx';
import { useNativeChange, useProject } from '../../ui/hooks.js';

export default function TempoControls() {
  const p = useProject();
  const bpmRef = useRef(null);

  // hodnotu ze stavu propsat do pole (načtený projekt…), ale ne uprostřed psaní
  useEffect(() => {
    const el = bpmRef.current;
    if (el && document.activeElement !== el) el.value = p.bpm;
  });

  useNativeChange(bpmRef, () => {
    const el = bpmRef.current;
    const v = Math.round(+el.value);
    store.update((prj) => {
      prj.bpm = Number.isFinite(v) && v > 0 ? clamp(v, 40, 240) : prj.bpm;
    }, { audio: 'sync' });
    el.value = store.project.bpm;
  });

  return (
    <div className="group">
      <div className="field tiny">
        <label>BPM</label>
        {/* neřízený input: hodnota se potvrzuje až nativní událostí change */}
        <input ref={bpmRef} type="number" min="40" max="240" step="1" defaultValue={p.bpm} />
      </div>
      <Knob
        label="SWING" min={0} max={0.6} value={p.swing} size={34} def={0.1}
        format={(v) => Math.round((v / 0.6) * 100) + '%'}
        onChange={(v) => store.update((prj) => { prj.swing = v; })}
      />
      <Knob
        label="MASTER" min={0} max={1} value={p.master} size={34} def={0.8}
        format={(v) => Math.round(v * 100) + '%'}
        onChange={(v) => store.update((prj) => { prj.master = v; }, { audio: 'sync' })}
      />
    </div>
  );
}
