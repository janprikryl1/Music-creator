/* ============================================================
   MUSIC CREATOR — Piano roll (canvas)
   Toolbar je React, mřížka a noty se kreslí imperativně do
   canvasu (překreslení při změně projektu, kroku nebo velikosti).
   ============================================================ */
import { useEffect, useRef, useState } from 'react';
import engine from '../../core/engine.js';
import store from '../../core/store.js';
import T from '../../core/transport.js';
import * as P from '../../core/project.js';
import { useCurrentStep, useProject } from '../../ui/hooks.js';

const GUTTER = 58, RULER = 22;
const PITCH_HI = 108, PITCH_LO = 24;
const ROWS = PITCH_HI - PITCH_LO + 1;

/** stav pohledu přežije přepnutí záložky (komponenta se odmountuje) */
const view = { rowH: 15, colW: 26, scrollY: 0, scrollX: 0, centeredFor: -1 };

const LENS = [
  { value: 1, label: '1/16' }, { value: 2, label: '1/8' }, { value: 4, label: '1/4' },
  { value: 8, label: '1/2' }, { value: 16, label: '1 takt' }
];

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

export default function PianoRoll() {
  const p = useProject();
  const step = useCurrentStep();
  const canvasRef = useRef(null);
  const [newLen, setNewLen] = useState(1);
  const [newVel, setNewVel] = useState(0.9);
  const [, setZoom] = useState(view.rowH);

  const pat = P.pattern(p);
  const ch = P.channel(p);
  const notes = P.patData(pat, ch.id).notes;
  const now = step < 0 ? -1 : T.mode === 'song' ? step % pat.len : step;

  // proměnlivý stav interakce — nemá spouštět React render
  const ia = useRef({ drag: null, hover: null, newLen: 1, newVel: 0.9 });
  ia.current.newLen = newLen;
  ia.current.newVel = newVel;
  const nowRef = useRef(now);
  nowRef.current = now;

  /* ---------- geometrie ---------- */
  const g = useRef(null);
  if (!g.current) {
    const cv = () => canvasRef.current;
    const gridH = () => Math.max(60, cv().clientHeight - RULER);
    const clampScroll = (v) => Math.max(0, Math.min(ROWS * view.rowH - gridH(), v));
    g.current = {
      gridH, clampScroll,
      centerOn: (note) => { view.scrollY = clampScroll((PITCH_HI - note) * view.rowH - gridH() / 2); },
      pitchAt: (y) => PITCH_HI - Math.floor((y - RULER + view.scrollY) / view.rowH),
      stepAt: (x) => Math.floor((x - GUTTER + view.scrollX) / view.colW),
      xOfStep: (s) => GUTTER + s * view.colW - view.scrollX,
      yOfPitch: (pp) => RULER + (PITCH_HI - pp) * view.rowH - view.scrollY
    };
  }
  const G = g.current;

  const data = () => P.patData(P.pattern(store.project), P.channel(store.project).id);
  const noteAt = (st, pitch, x) => {
    const ns = data().notes;
    for (let i = ns.length - 1; i >= 0; i--) {
      const n = ns[i];
      if (n.n === pitch && st >= n.s && st < n.s + n.l) return { n, edge: x > G.xOfStep(n.s + n.l) - 7 };
    }
    return null;
  };

  /* ---------- kreslení ---------- */
  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const prj = store.project;
    const Pt = P.pattern(prj), C0 = P.channel(prj);
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const cw = canvas.clientWidth, chh = canvas.clientHeight;
    if (canvas.width !== cw * dpr || canvas.height !== chh * dpr) {
      canvas.width = cw * dpr;
      canvas.height = chh * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(document.documentElement);
    const C = (n, f) => (css.getPropertyValue(n) || f).trim() || f;
    const bg = C('--pr-bg', '#14151a'), line = C('--pr-line', '#23252d');
    const rowH = view.rowH;

    view.colW = Math.max(14, Math.min(44, (cw - GUTTER) / Math.min(Pt.len, 32)));
    const colW = view.colW;
    view.scrollY = G.clampScroll(view.scrollY);
    const maxX = Math.max(0, Pt.len * colW - (cw - GUTTER));
    view.scrollX = Math.max(0, Math.min(maxX, view.scrollX));

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, chh);

    const h = G.gridH();
    const firstRow = Math.floor(view.scrollY / rowH);
    const lastRow = Math.min(ROWS - 1, Math.ceil((view.scrollY + h) / rowH));

    for (let r = firstRow; r <= lastRow; r++) {
      const pp = PITCH_HI - r;
      const y = RULER + r * rowH - view.scrollY;
      ctx.fillStyle = engine.isBlack(pp) ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.055)';
      ctx.fillRect(GUTTER, y, cw - GUTTER, rowH - 1);
      if (pp % 12 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fillRect(GUTTER, y + rowH - 1, cw - GUTTER, 1);
      }
    }
    for (let s = 0; s <= Pt.len; s++) {
      const x = Math.round(G.xOfStep(s)) + 0.5;
      if (x < GUTTER - 1 || x > cw) continue;
      ctx.strokeStyle = s % 16 === 0 ? 'rgba(255,255,255,0.22)' : s % 4 === 0 ? 'rgba(255,255,255,0.11)' : line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, RULER);
      ctx.lineTo(x, chh);
      ctx.stroke();
    }

    P.patData(Pt, C0.id).notes.forEach((n) => {
      const x = G.xOfStep(n.s), y = G.yOfPitch(n.n);
      if (y + rowH < RULER || y > chh || x > cw) return;
      const w = Math.max(6, n.l * colW - 2);
      ctx.globalAlpha = 0.45 + n.v * 0.55;
      ctx.fillStyle = C0.color;
      roundRect(ctx, x + 1, y + 1, w, rowH - 3, 3);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 1;
      roundRect(ctx, x + 1.5, y + 1.5, w - 1, rowH - 4, 3);
      ctx.stroke();
      if (rowH >= 13 && n.l * colW > 34) {
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.font = '9px ui-monospace, monospace';
        ctx.fillText(engine.noteName(n.n), x + 5, y + rowH - 5);
      }
    });

    const { hover, drag } = ia.current;
    if (hover && !drag && hover.step >= 0 && hover.step < Pt.len) {
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.strokeRect(G.xOfStep(hover.step) + 1.5, G.yOfPitch(hover.pitch) + 1.5, colW * ia.current.newLen - 2, rowH - 4);
    }

    const st = nowRef.current;
    if (st >= 0) {
      const x = G.xOfStep(st);
      ctx.fillStyle = 'rgba(255,122,69,0.18)';
      ctx.fillRect(x, RULER, colW, chh - RULER);
      ctx.fillStyle = C('--accent', '#ff7a45');
      ctx.fillRect(x, RULER, 2, chh - RULER);
    }

    ctx.fillStyle = C('--panel-2', '#1b1c22');
    ctx.fillRect(0, RULER, GUTTER, chh - RULER);
    for (let r = firstRow; r <= lastRow; r++) {
      const pp = PITCH_HI - r;
      const y = RULER + r * rowH - view.scrollY;
      const black = engine.isBlack(pp);
      ctx.fillStyle = black ? '#191a1f' : '#d8dbe4';
      ctx.fillRect(0, y, GUTTER - (black ? 18 : 6), rowH - 1);
      if (pp % 12 === 0 && rowH >= 11) {
        ctx.fillStyle = '#5a6070';
        ctx.font = '9px ui-monospace, monospace';
        ctx.fillText(engine.noteName(pp), GUTTER - 26, y + rowH - 4);
      }
    }
    ctx.fillStyle = C('--panel-2', '#1b1c22');
    ctx.fillRect(0, 0, cw, RULER);
    ctx.fillStyle = '#6a7083';
    ctx.font = '10px ui-monospace, monospace';
    for (let s = 0; s < Pt.len; s += 4) {
      const x = G.xOfStep(s);
      if (x < GUTTER - 2) continue;
      ctx.fillText(s % 16 === 0 ? String(s / 16 + 1) : '·', x + 4, 14);
    }
    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(0, RULER + 0.5);
    ctx.lineTo(cw, RULER + 0.5);
    ctx.stroke();
  };
  const drawRef = useRef(draw);
  drawRef.current = draw;

  // vycentrovat na tón kanálu při prvním zobrazení a po výměně projektu
  useEffect(() => {
    if (view.centeredFor !== store.loadId) {
      view.centeredFor = store.loadId;
      G.centerOn(P.channel(store.project).note);
    }
  });
  // překreslit po každém renderu (změna projektu, kroku, zoomu…)
  useEffect(() => draw());

  /* ---------- myš ---------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    const prj = () => store.project;
    const chan = () => P.channel(store.project);
    const patLen = () => P.pattern(store.project).len;
    const pos = (ev) => {
      const r = canvas.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top };
    };
    const removeNote = (n) => store.update(() => { const ns = data().notes; ns.splice(ns.indexOf(n), 1); });

    const onDown = (ev) => {
      const { x, y } = pos(ev);
      if (x < GUTTER) { engine.preview(prj(), chan(), G.pitchAt(y), 0.4); return; }
      if (y < RULER) return;
      const st = G.stepAt(x), pitch = G.pitchAt(y);
      if (st < 0 || st >= patLen() || pitch < PITCH_LO || pitch > PITCH_HI) return;
      const hit = noteAt(st, pitch, x);
      const erase = ev.button === 2 || ev.ctrlKey;
      if (erase) {
        ia.current.drag = { mode: 'erase' };
        if (hit) removeNote(hit.n);
        return;
      }
      if (hit) {
        ia.current.drag = hit.edge
          ? { mode: 'len', n: hit.n }
          : { mode: 'move', n: hit.n, dx: st - hit.n.s };
        engine.preview(prj(), chan(), hit.n.n, 0.3);
        drawRef.current();
      } else {
        const n = { s: st, n: pitch, l: ia.current.newLen, v: ia.current.newVel };
        ia.current.drag = { mode: 'len', n };
        engine.preview(prj(), chan(), pitch, 0.3);
        store.update(() => data().notes.push(n));
      }
    };

    const onMove = (ev) => {
      const { x, y } = pos(ev);
      const st = G.stepAt(x), pitch = G.pitchAt(y);
      const inGrid = x > GUTTER && y > RULER;
      ia.current.hover = inGrid ? { step: st, pitch } : null;
      const drag = ia.current.drag;
      if (!drag) {
        const hit = inGrid ? noteAt(st, pitch, x) : null;
        canvas.style.cursor = x < GUTTER ? 'pointer' : hit ? (hit.edge ? 'ew-resize' : 'grab') : 'crosshair';
        drawRef.current();
        return;
      }
      if (drag.mode === 'erase') {
        const hit = noteAt(st, pitch, x);
        if (hit) removeNote(hit.n);
        return;
      }
      if (drag.mode === 'len') {
        const l = Math.max(1, Math.min(patLen() - drag.n.s, st - drag.n.s + 1));
        if (l !== drag.n.l) {
          store.update(() => { drag.n.l = l; });
          setNewLen(l);
        }
        return;
      }
      if (drag.mode === 'move') {
        const ns = Math.max(0, Math.min(patLen() - drag.n.l, st - drag.dx));
        const np = Math.max(PITCH_LO, Math.min(PITCH_HI, pitch));
        if (ns !== drag.n.s || np !== drag.n.n) {
          if (np !== drag.n.n) engine.preview(prj(), chan(), np, 0.25);
          store.update(() => { drag.n.s = ns; drag.n.n = np; });
        }
      }
    };
    const onUp = () => {
      if (ia.current.drag) { ia.current.drag = null; drawRef.current(); }
    };
    const onLeave = () => { ia.current.hover = null; drawRef.current(); };
    const onWheel = (ev) => {
      ev.preventDefault();
      if (ev.shiftKey) view.scrollX = Math.max(0, view.scrollX + ev.deltaY * 0.5);
      else view.scrollY = G.clampScroll(view.scrollY + ev.deltaY * 0.6);
      drawRef.current();
    };
    const onResize = () => drawRef.current();
    const noMenu = (e) => e.preventDefault();

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('contextmenu', noMenu);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('resize', onResize);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', noMenu);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('resize', onResize);
    };
    // handlery čtou vše přes store/ref, stačí je navázat jednou
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const zoom = (d) => {
    view.rowH = Math.max(9, Math.min(30, view.rowH + d));
    setZoom(view.rowH);
  };
  const clearNotes = () => {
    if (!notes.length || !confirm('Vymazat všechny noty kanálu „' + ch.name + '“?')) return;
    store.update(() => { P.patData(pat, ch.id).notes = []; });
  };

  return (
    <>
      <div className="toolbar">
        <span className="tb-title">
          <b style={{ color: ch.color }}>{ch.name}</b>
          {' · ' + pat.name + ' · ' + pat.len + ' kroků · ' + notes.length + ' not'}
        </span>
        <span className="tb-sep" />
        <label className="tb-lab">Délka</label>
        <select value={LENS.some((l) => l.value === newLen) ? newLen : ''} onChange={(e) => setNewLen(+e.target.value)}>
          {!LENS.some((l) => l.value === newLen) && <option value="">{newLen}/16</option>}
          {LENS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
        <label className="tb-lab">Vel</label>
        <input type="range" min="0.2" max="1" step="0.05" value={newVel} onChange={(e) => setNewVel(+e.target.value)} />
        <span className="tb-sep" />
        <button className="btn ghost" onClick={() => zoom(-3)}>−</button>
        <button className="btn ghost" onClick={() => zoom(3)}>+</button>
        <button className="btn ghost" onClick={clearNotes}>Vymazat noty</button>
        <span className="tb-hint">tažením nakreslíš notu · pravé tlačítko maže · kolečko = posun</span>
      </div>
      <div className="pr-wrap">
        <canvas ref={canvasRef} className="pr-canvas" />
      </div>
    </>
  );
}
