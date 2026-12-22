/* ============================================================
   MUSIC CREATOR — mixpult
   VU metry se kreslí přímo do DOM v rAF smyčce (60×/s),
   bez průchodu Reactím stavem.
   ============================================================ */
import { useRef } from 'react';
import engine from '../../core/engine.js';
import store from '../../core/store.js';
import * as P from '../../core/project.js';
import { Fader, Slider, fmtPan, fmtPct } from '../../ui/controls.jsx';
import { useAnimationFrame, useProject } from '../../ui/hooks.js';

const MASTER = '__master';
const buf = new Uint8Array(256);

function level(b) {
  let peak = 0;
  for (let i = 0; i < b.length; i++) {
    const v = Math.abs(b[i] - 128) / 128;
    if (v > peak) peak = v;
  }
  return Math.min(1, Math.pow(peak, 0.6));
}

function Meter({ id, fills }) {
  return (
    <div className="meter-wrap">
      <div className="meter">
        <div className="meter-fill" ref={(el) => { if (el) fills.current[id] = el; else delete fills.current[id]; }} />
      </div>
    </div>
  );
}

let revTimer = null;

export default function Mixer() {
  const p = useProject();
  const fills = useRef({});

  useAnimationFrame(() => {
    const g = engine.graph;
    if (!g) return;
    const f = fills.current;
    store.project.channels.forEach((ch) => {
      const el = f[ch.id], node = g.chans[ch.id];
      if (!el || !node || !node.an) return;
      node.an.getByteTimeDomainData(buf);
      el.style.height = level(buf) * 100 + '%';
    });
    if (f[MASTER] && g.masterAn) {
      g.masterAn.getByteTimeDomainData(buf);
      f[MASTER].style.height = level(buf) * 100 + '%';
    }
  });

  const set = (ch, key) => (v) => store.update(() => { ch[key] = v; }, { audio: 'sync' });

  return (
    <>
      <div className="toolbar">
        <span className="tb-title">Mixpult</span>
        <span className="tb-hint">dvojklik na fader = výchozí hodnota · REV / DLY jsou sendy do efektů</span>
      </div>
      <div className="mix-strips">
        {p.channels.map((ch) => (
          <div key={ch.id} className={'strip' + (ch.id === p.cur.channel ? ' sel' : '')} style={{ '--c': ch.color }}>
            <button className="strip-name"
              onClick={() => store.update((prj) => { prj.cur.channel = ch.id; }, { save: false })}>{ch.name}</button>
            <div className="strip-fader">
              <Fader value={ch.vol} height={130} def={0.8} onChange={set(ch, 'vol')} />
              <Meter id={ch.id} fills={fills} />
            </div>
            <Slider label="PAN" min={-1} max={1} value={ch.pan} def={0} format={fmtPan} onChange={set(ch, 'pan')} />
            <Slider label="REV" min={0} max={1} value={ch.rev} format={fmtPct} onChange={set(ch, 'rev')} />
            <Slider label="DLY" min={0} max={1} value={ch.dly} format={fmtPct} onChange={set(ch, 'dly')} />
            <div className="strip-btns">
              <button className={'mini' + (ch.mute ? ' on-mute' : '')}
                onClick={() => store.update(() => { ch.mute = !ch.mute; }, { audio: 'sync' })}>M</button>
              <button className={'mini' + (ch.solo ? ' on-solo' : '')}
                onClick={() => store.update((prj) => P.toggleSolo(prj, ch), { audio: 'sync' })}>S</button>
            </div>
          </div>
        ))}

        <div className="strip master">
          <div className="strip-name master-name">MASTER</div>
          <div className="strip-fader">
            <Fader value={p.master} height={130} def={0.8}
              onChange={(v) => store.update((prj) => { prj.master = v; }, { audio: 'sync' })} />
            <Meter id={MASTER} fills={fills} />
          </div>
          <Slider label="SIZE" min={0.4} max={4} value={p.fx.revSize} def={2.2} format={(v) => v.toFixed(1) + 's'}
            onChange={(v) => {
              store.update((prj) => { prj.fx.revSize = v; });
              // nová impulsní odezva až po krátké pauze v tažení, bez přestavby celého grafu
              clearTimeout(revTimer);
              revTimer = setTimeout(() => engine.updateReverb(store.project), 150);
            }} />
          <Slider label="D.FB" min={0} max={0.85} value={p.fx.dlyFb} def={0.34} format={fmtPct}
            onChange={(v) => store.update((prj) => { prj.fx.dlyFb = v; }, { audio: 'sync' })} />
        </div>
      </div>
    </>
  );
}
