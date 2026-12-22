/* ============================================================
   MUSIC CREATOR — transport a plánovač kroků
   Lookahead scheduler: v intervalu 25 ms naplánuje vše,
   co má zaznít v příštích 120 ms, přesně na audio hodinách.
   O UI nic neví — změny stavu oznamuje přes subscribe().
   ============================================================ */
import engine from './engine.js';
import store from './store.js';
import { pattern } from './project.js';

const LOOKAHEAD = 0.12;
const TICK = 25;

/** délka jednoho kroku (1/16) v sekundách */
function stepDur(prj) {
  // bpm <= 0 by dal záporný krok a nekonečnou smyčku v tick()
  const bpm = Number.isFinite(prj.bpm) ? Math.min(240, Math.max(40, prj.bpm)) : 128;
  return 60 / bpm / 4;
}
/** posun kroku kvůli swingu (každý druhý krok dozadu) */
function swingOffset(prj, step) {
  const sw = Number.isFinite(prj.swing) ? Math.min(0.6, Math.max(0, prj.swing)) : 0;
  return step % 2 ? sw * 0.42 * stepDur(prj) : 0;
}

/** souvislé bloky taktů pro daný pattern v playlistu */
function runsOf(prj, patId) {
  const row = prj.song.rows[patId] || [];
  const runs = [];
  let start = -1;
  for (let b = 0; b <= prj.song.bars; b++) {
    const on = b < prj.song.bars && row[b];
    if (on && start < 0) start = b;
    if (!on && start >= 0) {
      runs.push({ start: start, end: b - 1 });
      start = -1;
    }
  }
  return runs;
}
function songBars(prj) {
  let last = 0;
  prj.patterns.forEach((p) => {
    const row = prj.song.rows[p.id] || [];
    for (let b = 0; b < prj.song.bars; b++) if (row[b]) last = Math.max(last, b + 1);
  });
  return last;
}

/** délka smyčky v krocích podle režimu */
function loopLen(prj, mode) {
  if (mode === 'song') return Math.max(16, songBars(prj) * 16);
  return Math.max(1, pattern(prj).len | 0);
}

/** události znějící na daném globálním kroku */
function eventsAt(prj, mode, gstep, out) {
  out = out || [];
  const sd = stepDur(prj);
  const push = (pat, local) => {
    prj.channels.forEach((ch) => {
      const d = pat.data[ch.id];
      if (!d) return;
      const v = d.steps[local];
      if (v) out.push({ ch: ch, note: ch.note, vel: v, dur: sd * 0.9 });
      for (let i = 0; i < d.notes.length; i++) {
        const nt = d.notes[i];
        if (nt.s === local) out.push({ ch: ch, note: nt.n, vel: nt.v, dur: nt.l * sd * 0.98 });
      }
    });
  };
  if (mode === 'song') {
    const bar = Math.floor(gstep / 16);
    prj.patterns.forEach((pat) => {
      const runs = runsOf(prj, pat.id);
      for (let i = 0; i < runs.length; i++) {
        const r = runs[i];
        if (bar >= r.start && bar <= r.end) {
          const local = (gstep - r.start * 16) % pat.len;
          push(pat, local);
          break;
        }
      }
    });
  } else {
    const pat = pattern(prj);
    push(pat, gstep % pat.len);
  }
  return out;
}

const listeners = new Set();
let snapshot = { playing: false, mode: 'pattern' };

const T = {
  playing: false,
  mode: 'pattern',
  step: 0,          // další krok k naplánování
  nextTime: 0,      // čas tohoto kroku na audio hodinách
  startTime: 0,
  timer: null,

  /** odběr změn (play/stop/režim) — pro useSyncExternalStore */
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  getSnapshot: () => snapshot,
  _emit() {
    snapshot = { playing: this.playing, mode: this.mode };
    listeners.forEach((l) => l());
  },

  /** @returns {boolean} false, když prohlížeč neumí Web Audio */
  toggle() {
    if (this.playing) { this.stop(); return true; }
    return this.start();
  },
  start() {
    const prj = store.project;
    const live = engine.ensure(prj);
    if (!live) return false;
    engine.sync(prj);
    this.playing = true;
    this.step = 0;
    this.nextTime = live.ctx.currentTime + 0.08;
    this.startTime = this.nextTime;
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), TICK);
    this.tick();
    this._emit();
    return true;
  },
  stop() {
    this.playing = false;
    clearInterval(this.timer);
    this.timer = null;
    this.step = 0;
    this._emit();
  },
  setMode(m) {
    if (m !== 'pattern' && m !== 'song') return;
    const wasPlaying = this.playing;
    this.mode = m;
    if (wasPlaying) { this.stop(); this.start(); }
    this._emit();
  },

  tick() {
    if (!this.playing) return;
    const prj = store.project;
    const live = engine.live;
    if (!live) return;
    const ctx = live.ctx;
    const sd = stepDur(prj);
    // karta byla na pozadí (timer přiškrcený) -> zmeškané kroky přeskočit, ne je přehrát naráz
    const behind = ctx.currentTime - this.nextTime;
    if (behind > 0.25) {
      const skip = Math.ceil(behind / sd);
      this.step += skip;
      this.nextTime += skip * sd;
    }
    let guard = 0;
    while (this.nextTime < ctx.currentTime + LOOKAHEAD && guard++ < 256) {
      const len = loopLen(prj, this.mode);
      const g = this.step % len;
      const evs = eventsAt(prj, this.mode, g, []);
      const t = this.nextTime + swingOffset(prj, g);
      for (let i = 0; i < evs.length; i++) {
        const e = evs[i];
        engine.trigger(live.graph, e.ch, e.note, e.vel, t, e.dur);
      }
      this.step++;
      this.nextTime += sd;
    }
  },

  /** krok, který právě zní (pro zobrazení přehrávací hlavy) */
  currentStep() {
    const prj = store.project;
    const live = engine.live;
    if (!this.playing || !live || !prj) return -1;
    const sd = stepDur(prj);
    const el = live.ctx.currentTime - this.startTime;
    if (el < 0) return -1;
    const len = loopLen(prj, this.mode);
    return Math.floor(el / sd) % len;
  },

  stepDur, swingOffset, eventsAt, loopLen, songBars, runsOf
};

export default T;
