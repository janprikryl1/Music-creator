/* ============================================================
   SONORA STUDIO — Channel rack (step sequencer)
   ============================================================ */
import { memo } from 'react';
import engine from '../../core/engine.js';
import store from '../../core/store.js';
import T from '../../core/transport.js';
import * as P from '../../core/project.js';
import { Knob, fmtPan } from '../../ui/controls.jsx';
import { useCurrentStep, usePaintDrag, useProject } from '../../ui/hooks.js';
import { toast } from '../../ui/toast.jsx';

/** krok v racku, který právě hraje (v SONG režimu podle délky patternu) */
function rackStep(step, mode, patLen) {
  if (step < 0) return -1;
  return mode === 'song' ? step % patLen : step;
}

function ChannelRow({ ch, pat, selected, now, paint }) {
  const p = store.project;
  const d = P.patData(pat, ch.id);
  const instDef = engine.instrument(ch.inst);

  const applyStep = (i, value) => {
    if (d.steps[i] === value) return;
    store.update(() => { d.steps[i] = value; });
    if (value && !T.playing) engine.preview(p, ch);
  };

  const onStepDown = (e, i) => {
    e.preventDefault();
    if (p.cur.channel !== ch.id) store.update((prj) => { prj.cur.channel = ch.id; }, { save: false });
    const erase = e.button === 2 || e.ctrlKey;
    paint.current = { value: erase ? 0 : d.steps[i] ? 0 : e.shiftKey ? 1 : 0.8 };
    applyStep(i, paint.current.value);
  };

  return (
    <div className={'ch-row' + (selected ? ' sel' : '')}>
      <div className="ch-left">
        <button
          className={'ch-led' + (ch.mute ? ' off' : '') + (ch.solo ? ' solo' : '')}
          title="Klik = mute, Alt+klik = solo"
          style={{ '--c': ch.color }}
          onClick={(e) =>
            store.update((prj) => (e.altKey ? P.toggleSolo(prj, ch) : (ch.mute = !ch.mute)), { audio: 'sync' })
          }
        />
        <button
          className="ch-name"
          style={{ borderLeftColor: ch.color }}
          onClick={() => {
            store.update((prj) => { prj.cur.channel = ch.id; }, { save: false });
            engine.preview(p, ch);
          }}
          onDoubleClick={() => {
            const nv = prompt('Název kanálu', ch.name);
            if (nv && nv.trim()) store.update(() => { ch.name = nv.trim().slice(0, 18); });
          }}
        >
          <span>{ch.name}</span>
          <small>{instDef ? instDef.label : ch.inst}</small>
        </button>
        <div className="ch-knobs">
          <Knob label="VOL" min={0} max={1} value={ch.vol} size={30} def={0.8}
            onChange={(v) => store.update(() => { ch.vol = v; }, { audio: 'sync' })} />
          <Knob label="PAN" min={-1} max={1} value={ch.pan} size={30} def={0} format={fmtPan}
            onChange={(v) => store.update(() => { ch.pan = v; }, { audio: 'sync' })} />
        </div>
      </div>
      <div className="ch-steps" onContextMenu={(e) => e.preventDefault()}>
        {d.steps.map((v, i) => (
          <div
            key={i}
            className={'step' + (i % 4 === 0 ? ' b4' : '') + (v ? ' on' : '') + (i === now ? ' now' : '')}
            style={v ? { '--c': ch.color, '--v': 0.35 + v * 0.65 } : undefined}
            onPointerDown={(e) => onStepDown(e, i)}
            onPointerOver={() => { if (paint.current) applyStep(i, paint.current.value); }}
          />
        ))}
      </div>
    </div>
  );
}

function ChannelRack() {
  const p = useProject();
  const step = useCurrentStep();
  const paint = usePaintDrag();
  const pat = P.pattern(p);
  const now = rackStep(step, T.mode, pat.len);

  const addChannel = () => {
    if (!store.update((prj) => P.addChannel(prj, 'pluck'), { audio: 'rebuild' }))
      toast('Maximální počet kanálů je ' + P.LIMITS.channels, 'err');
  };
  const removeChannel = () => {
    const ch = P.channel(p);
    if (confirm('Smazat kanál „' + ch.name + '“?'))
      store.update((prj) => P.removeChannel(prj, ch.id), { audio: 'rebuild' });
  };

  return (
    <section className="panel rack">
      <div className="panel-head">
        <h2>Channel rack</h2>
        <span className="muted">klikáním kresli kroky</span>
      </div>
      <div className="rack-scroll">
        <div>
          <div className="ch-row head">
            <div className="ch-head-pad" />
            <div className="ch-steps">
              {Array.from({ length: pat.len }, (_, i) => (
                <div key={i} className={'step-num' + (i % 4 === 0 ? ' b4' : '')}>{i % 4 === 0 ? i / 4 + 1 : ''}</div>
              ))}
            </div>
          </div>
          {p.channels.map((ch) => (
            <ChannelRow key={ch.id} ch={ch} pat={pat} selected={ch.id === p.cur.channel} now={now} paint={paint} />
          ))}
          <div className="rack-foot">
            <button className="btn ghost" onClick={addChannel}>+ Kanál</button>
            <button className="btn ghost danger" onClick={removeChannel}>− Smazat</button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default memo(ChannelRack);
