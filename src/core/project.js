/* ============================================================
 MUSIC CREATOR — datový model projektu
 ============================================================ */
import E from './engine.js';


let seq = 1;
const uid = (p) => p + (Date.now().toString(36).slice(-4)) + (seq++).toString(36);

/* ---------- limity a validační pomocníci ---------- */
const LIMITS = { channels: 64, patterns: 128, bars: 256, notes: 2048, fileBytes: 5 * 1024 * 1024 };
const PAT_LENS = [16, 32, 64];
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const hasOwn = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);
/** číslo v rozsahu, jinak výchozí hodnota (řetězce, null, NaN, Infinity => def) */
const num = (v, def, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? clampN(v, lo, hi) : def);
const int = (v, def, lo, hi) => Math.round(num(v, def, lo, hi));
const str = (v, def, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : def);
/** id smí být jen jednoduchý řetězec a nesmí kolidovat s Object.prototype (__proto__, constructor…) */
const validId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(v) && !(v in Object.prototype);

/* ---------- konstruktory ---------- */
function makeChannel(inst, name, over) {
  const def = E.instrument(inst);
  return Object.assign(
    {
      id: uid('c'),
      name: name || (def ? def.label : inst),
      inst: inst,
      note: def ? def.note : 60,
      params: {},
      vol: 0.8,
      pan: 0,
      mute: false,
      solo: false,
      rev: 0.08,
      dly: 0,
      color: def ? def.color : '#8aa0c0'
    },
    over || {}
  );
}

function emptyChanData(len) {
  return { steps: new Array(len).fill(0), notes: [] };
}

function makePattern(name, len, channels) {
  const p = { id: uid('p'), name: name, len: len || 16, data: {} };
  (channels || []).forEach((ch) => (p.data[ch.id] = emptyChanData(p.len)));
  return p;
}

/** "x..x..x." -> pole velocit; velká X = akcent */
function steps(str, len) {
  const out = new Array(len).fill(0);
  for (let i = 0; i < Math.min(str.length, len); i++) {
    const c = str[i];
    if (c === 'x') out[i] = 0.8;
    else if (c === 'X') out[i] = 1;
    else if (c === 'o') out[i] = 0.5;
  }
  return out;
}
const n = (s, note, l, v) => ({ s: s, n: note, l: l || 1, v: v === undefined ? 0.9 : v });

/* ---------- prázdný projekt ---------- */
function newProject() {
  const chans = [
    makeChannel('kick', 'Kick'),
    makeChannel('clap', 'Clap'),
    makeChannel('hat', 'Hi-hat'),
    makeChannel('snare', 'Snare'),
    makeChannel('bass', 'Bass'),
    makeChannel('pluck', 'Pluck'),
    makeChannel('lead', 'Lead'),
    makeChannel('pad', 'Pad')
  ];
  const prj = {
    version: 1,
    name: 'Nový projekt',
    bpm: 128,
    swing: 0.1,
    master: 0.8,
    fx: { revSize: 2.2, dlyFb: 0.34 },
    channels: chans,
    patterns: [makePattern('Pattern 1', 16, chans)],
    song: { bars: 32, rows: {} },
    cur: { pattern: null, channel: chans[0].id }
  };
  prj.cur.pattern = prj.patterns[0].id;
  prj.song.rows[prj.patterns[0].id] = new Array(prj.song.bars).fill(0);
  return prj;
}

/* ---------- ukázkový projekt (zní hned po spuštění) ---------- */
function demoProject() {
  const prj = newProject();
  prj.name = 'Demo — Neon Drive';
  const byName = {};
  prj.channels.forEach((c) => (byName[c.name] = c));

  prj.channels.forEach((c) => {
    if (c.name === 'Pad') { c.rev = 0.45; c.vol = 0.55; c.dly = 0.1; }
    if (c.name === 'Pluck') { c.rev = 0.3; c.dly = 0.28; c.vol = 0.6; c.pan = 0.25; }
    if (c.name === 'Lead') { c.rev = 0.2; c.dly = 0.18; c.vol = 0.55; }
    if (c.name === 'Clap') { c.rev = 0.22; }
    if (c.name === 'Hi-hat') { c.vol = 0.55; c.pan = -0.2; }
    if (c.name === 'Bass') { c.vol = 0.85; }
  });

  const P1 = prj.patterns[0];
  P1.name = 'Groove';
  const set = (pat, ch, str) => (pat.data[ch.id].steps = steps(str, pat.len));
  const put = (pat, ch, arr) => (pat.data[ch.id].notes = arr);

  set(P1, byName.Kick, 'X...x..X..x.X...');
  set(P1, byName.Clap, '....X.......X...');
  set(P1, byName['Hi-hat'], '..x...x.o.x...x.');
  set(P1, byName.Snare, '..............o.');
  put(P1, byName.Bass, [
    n(0, 33, 3, 1), n(4, 33, 2, 0.8), n(7, 40, 1, 0.75),
    n(8, 41, 3, 0.95), n(12, 36, 2, 0.85), n(15, 43, 1, 0.7)
  ]);
  put(P1, byName.Pluck, [
    n(2, 69, 1, 0.8), n(4, 72, 1, 0.75), n(6, 76, 1, 0.7),
    n(10, 72, 1, 0.8), n(12, 69, 1, 0.7), n(14, 67, 1, 0.65)
  ]);
  put(P1, byName.Pad, [n(0, 57, 8, 0.7), n(0, 60, 8, 0.6), n(0, 64, 8, 0.6),
    n(8, 53, 8, 0.7), n(8, 57, 8, 0.6), n(8, 60, 8, 0.6)]);
  put(P1, byName.Lead, [n(0, 76, 2, 0.8), n(3, 79, 1, 0.75), n(6, 81, 4, 0.8)]);

  // Pattern 2 — variace s fillem
  const P2 = clonePattern(prj, P1, 'Fill');
  set(P2, byName.Kick, 'X...x..X..x.X.x.');
  set(P2, byName['Hi-hat'], '..x.x.x.x.x.xxxx');
  set(P2, byName.Snare, '............x.xx');
  put(P2, byName.Lead, [n(0, 76, 1, 0.8), n(2, 79, 1, 0.8), n(4, 83, 1, 0.85),
    n(6, 81, 2, 0.8), n(10, 79, 1, 0.8), n(12, 76, 4, 0.85)]);

  // Pattern 3 — breakdown
  const P3 = makePattern('Breakdown', 16, prj.channels);
  prj.patterns.push(P3);
  prj.song.rows[P3.id] = new Array(prj.song.bars).fill(0);
  set(P3, byName.Kick, 'X.......X.......');
  set(P3, byName['Hi-hat'], '....x.......x...');
  put(P3, byName.Pad, [n(0, 55, 16, 0.75), n(0, 58, 16, 0.6), n(0, 62, 16, 0.6)]);
  put(P3, byName.Pluck, [n(0, 70, 1, 0.7), n(3, 74, 1, 0.7), n(6, 77, 1, 0.7),
    n(9, 74, 1, 0.65), n(12, 70, 1, 0.6)]);

  // playlist: 4× groove, fill, 2× groove, breakdown...
  const rows = prj.song.rows;
  [0, 1, 2, 4, 5, 6, 8, 9, 10].forEach((b) => (rows[P1.id][b] = 1));
  [3, 7, 11].forEach((b) => (rows[P2.id][b] = 1));
  [12, 13, 14, 15].forEach((b) => (rows[P3.id][b] = 1));
  return prj;
}

/* ---------- operace ---------- */
function patData(pat, chId) {
  if (!hasOwn(pat.data, chId)) pat.data[chId] = emptyChanData(pat.len);
  const d = pat.data[chId];
  if (d.steps.length !== pat.len) {
    const old = d.steps;
    d.steps = new Array(pat.len).fill(0);
    for (let i = 0; i < pat.len; i++) d.steps[i] = old[i % old.length] || 0;
  }
  return d;
}
function pattern(prj, id) {
  return prj.patterns.find((p) => p.id === (id || prj.cur.pattern)) || prj.patterns[0];
}
function channel(prj, id) {
  return prj.channels.find((c) => c.id === (id || prj.cur.channel)) || prj.channels[0];
}
function addChannel(prj, inst) {
  if (prj.channels.length >= LIMITS.channels) return null;
  const ch = makeChannel(inst || 'pluck');
  prj.channels.push(ch);
  prj.patterns.forEach((p) => (p.data[ch.id] = emptyChanData(p.len)));
  prj.cur.channel = ch.id;
  return ch;
}
function removeChannel(prj, id) {
  if (prj.channels.length <= 1) return;
  const i = prj.channels.findIndex((c) => c.id === id);
  if (i < 0) return;
  prj.channels.splice(i, 1);
  prj.patterns.forEach((p) => delete p.data[id]);
  if (prj.cur.channel === id) prj.cur.channel = prj.channels[Math.max(0, i - 1)].id;
}
function addPattern(prj, name) {
  if (prj.patterns.length >= LIMITS.patterns) return null;
  const p = makePattern(name || 'Pattern ' + (prj.patterns.length + 1), pattern(prj).len, prj.channels);
  prj.patterns.push(p);
  prj.song.rows[p.id] = new Array(prj.song.bars).fill(0);
  prj.cur.pattern = p.id;
  return p;
}
function clonePattern(prj, src, name) {
  if (prj.patterns.length >= LIMITS.patterns) return null;
  src = src || pattern(prj);
  const p = { id: uid('p'), name: name || src.name + ' copy', len: src.len, data: {} };
  Object.keys(src.data).forEach((k) => {
    p.data[k] = { steps: src.data[k].steps.slice(), notes: src.data[k].notes.map((x) => Object.assign({}, x)) };
  });
  prj.patterns.push(p);
  prj.song.rows[p.id] = new Array(prj.song.bars).fill(0);
  prj.cur.pattern = p.id;
  return p;
}
function clearPattern(prj, pat) {
  pat = pat || pattern(prj);
  prj.channels.forEach((ch) => (pat.data[ch.id] = emptyChanData(pat.len)));
}
function removePattern(prj, id) {
  if (prj.patterns.length <= 1) return;
  const i = prj.patterns.findIndex((p) => p.id === id);
  if (i < 0) return;
  prj.patterns.splice(i, 1);
  delete prj.song.rows[id];
  if (prj.cur.pattern === id) prj.cur.pattern = prj.patterns[Math.max(0, i - 1)].id;
}
/** má pattern od kroku `from` dál nějaké kroky nebo noty? (před zkrácením) */
function hasContentFrom(prj, pat, from) {
  return prj.channels.some((ch) => {
    const d = patData(pat, ch.id);
    return d.steps.some((v, i) => i >= from && v) || d.notes.some((x) => x.s + x.l > from);
  });
}
function setPatternLen(prj, pat, len) {
  if (PAT_LENS.indexOf(len) < 0) return;
  pat.len = len;
  prj.channels.forEach((ch) => {
    const d = patData(pat, ch.id);
    d.notes = d.notes.filter((x) => x.s < len);
    d.notes.forEach((x) => (x.l = Math.min(x.l, len - x.s)));
  });
}

/* ---------- generátor (kostka) ---------- */
const SCALES = {
  moll: [0, 2, 3, 5, 7, 8, 10],
  dur: [0, 2, 4, 5, 7, 9, 11],
  pentatonika: [0, 3, 5, 7, 10],
  dorská: [0, 2, 3, 5, 7, 9, 10]
};
function randomize(prj, pat, opts) {
  opts = opts || {};
  pat = pat || pattern(prj);
  const len = pat.len;
  const scaleName = opts.scale || 'moll';
  const scale = SCALES[scaleName] || SCALES.moll;
  const root = opts.root === undefined ? 33 : opts.root; // A1
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const deg = () => pick(scale) + 12 * pick([0, 0, 1]);

  prj.channels.forEach((ch) => {
    const d = patData(pat, ch.id);
    const kind = E.instrument(ch.inst) ? E.instrument(ch.inst).kind : 'synth';
    d.steps = new Array(len).fill(0);
    d.notes = [];
    if (kind === 'drum') {
      const i = ch.inst;
      for (let s = 0; s < len; s++) {
        const beat = s % 4, bar16 = s % 16;
        let pr = 0;
        if (i === 'kick') pr = beat === 0 ? 0.85 : s % 8 === 6 ? 0.4 : 0.07;
        else if (i === 'clap' || i === 'snare') pr = bar16 % 8 === 4 ? 0.9 : 0.06;
        else if (i === 'hat') pr = beat === 2 ? 0.8 : s % 2 ? 0.35 : 0.12;
        else if (i === 'tom' || i === 'rim') pr = 0.12;
        else pr = 0.06;
        if (Math.random() < pr) d.steps[s] = 0.6 + Math.random() * 0.4;
      }
    } else {
      const inst = ch.inst;
      if (inst === 'bass') {
        for (let s = 0; s < len; s += 2) {
          if (Math.random() < 0.75)
            d.notes.push(n(s, root + pick([0, 0, 0, 5, 7, 3]), Math.random() < 0.3 ? 3 : 2, 0.8 + Math.random() * 0.2));
        }
      } else if (inst === 'pad') {
        for (let s = 0; s < len; s += 8) {
          const base = root + 24 + pick([0, 5, 7, 3]);
          [0, 3, 7].forEach((iv) => d.notes.push(n(s, base + iv, 8, 0.6)));
        }
      } else {
        for (let s = 0; s < len; s++) {
          if (Math.random() < (inst === 'pluck' ? 0.4 : 0.25))
            d.notes.push(n(s, root + 24 + deg(), pick([1, 1, 2, 4]), 0.6 + Math.random() * 0.35));
        }
      }
    }
  });
  return pat;
}

/* ---------- perzistence ---------- */
function cleanParams(instId, raw) {
  const out = {};
  const def = E.instrument(instId);
  if (!def || !raw || typeof raw !== 'object') return out;
  def.params.forEach((sp) => {
    if (!hasOwn(raw, sp.key)) return;
    let v = raw[sp.key];
    if (sp.type === 'choice') {
      if (v === 'saw') v = 'sawtooth'; // starší projekty
      if (sp.options.indexOf(v) >= 0) out[sp.key] = v;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      v = clampN(v, sp.min, sp.max);
      if (sp.step) v = Math.round(v / sp.step) * sp.step;
      out[sp.key] = v;
    }
  });
  return out;
}

function cleanChanData(raw, len) {
  const d = emptyChanData(len);
  if (!raw || typeof raw !== 'object') return d;
  if (Array.isArray(raw.steps)) {
    for (let i = 0; i < len; i++) d.steps[i] = num(raw.steps[i], 0, 0, 1);
  }
  if (Array.isArray(raw.notes)) {
    for (let i = 0; i < raw.notes.length && d.notes.length < LIMITS.notes; i++) {
      const x = raw.notes[i];
      if (!x || typeof x !== 'object') continue;
      const st = int(x.s, -1, -1, len);
      const nt = int(x.n, -1, -1, 128);
      if (st < 0 || st >= len || nt < 0 || nt > 127) continue;
      d.notes.push({ s: st, n: nt, l: int(x.l, 1, 1, len - st), v: num(x.v, 0.9, 0.02, 1) });
    }
  }
  return d;
}

/**
 * Z libovolných (nedůvěryhodných) dat postaví nový, čistý projekt.
 * Nic se nekopíruje naslepo: každé pole má typ, rozsah a výchozí hodnotu.
 */
function sanitize(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.channels) || !Array.isArray(raw.patterns))
    throw new Error('Neplatný projekt');
  const fx = raw.fx && typeof raw.fx === 'object' ? raw.fx : {};
  const song = raw.song && typeof raw.song === 'object' ? raw.song : {};
  const srcRows = song.rows && typeof song.rows === 'object' ? song.rows : {};
  const prj = {
    version: 1,
    name: str(raw.name, 'Projekt', 80),
    bpm: num(raw.bpm, 128, 40, 240),
    swing: num(raw.swing, 0.1, 0, 0.6),
    master: num(raw.master, 0.8, 0, 1),
    fx: { revSize: num(fx.revSize, 2.2, 0.4, 4), dlyFb: num(fx.dlyFb, 0.34, 0, 0.85) },
    channels: [],
    patterns: [],
    song: { bars: int(song.bars, 32, 1, LIMITS.bars), rows: {} },
    cur: { pattern: null, channel: null }
  };

  const seen = new Set();
  const freshId = (v, prefix) => {
    let id = validId(v) && !seen.has(v) ? v : null;
    while (!id || seen.has(id)) id = uid(prefix);
    seen.add(id);
    return id;
  };

  const chMap = []; // [původní id, čistý kanál]
  raw.channels.slice(0, LIMITS.channels).forEach((c) => {
    if (!c || typeof c !== 'object') return;
    const inst = E.instrument(c.inst) ? c.inst : 'pluck';
    const def = E.instrument(inst);
    const ch = {
      id: freshId(c.id, 'c'),
      name: str(c.name, def.label, 40),
      inst: inst,
      note: int(c.note, def.note, 24, 96),
      params: cleanParams(inst, c.params),
      vol: num(c.vol, 0.8, 0, 1),
      pan: num(c.pan, 0, -1, 1),
      mute: c.mute === true,
      solo: c.solo === true,
      rev: num(c.rev, 0, 0, 1),
      dly: num(c.dly, 0, 0, 1),
      color: typeof c.color === 'string' && COLOR_RE.test(c.color) ? c.color : def.color
    };
    prj.channels.push(ch);
    chMap.push([c.id, ch]);
  });
  if (!prj.channels.length) throw new Error('Projekt nemá žádné kanály');

  const patIds = {};
  raw.patterns.slice(0, LIMITS.patterns).forEach((p, idx) => {
    if (!p || typeof p !== 'object') return;
    const len = PAT_LENS.indexOf(p.len) >= 0 ? p.len : 16;
    const srcData = p.data && typeof p.data === 'object' ? p.data : {};
    const pat = { id: freshId(p.id, 'p'), name: str(p.name, 'Pattern ' + (idx + 1), 40), len: len, data: {} };
    chMap.forEach(([srcId, ch]) => {
      const src = typeof srcId === 'string' && hasOwn(srcData, srcId) ? srcData[srcId] : null;
      pat.data[ch.id] = cleanChanData(src, len);
    });
    const srcRow = typeof p.id === 'string' && hasOwn(srcRows, p.id) && Array.isArray(srcRows[p.id]) ? srcRows[p.id] : [];
    const row = new Array(prj.song.bars).fill(0);
    for (let b = 0; b < prj.song.bars; b++) row[b] = srcRow[b] ? 1 : 0;
    prj.song.rows[pat.id] = row;
    if (typeof p.id === 'string') patIds[p.id] = patIds[p.id] || pat.id;
    prj.patterns.push(pat);
  });
  if (!prj.patterns.length) throw new Error('Projekt nemá žádné patterny');

  const cur = raw.cur && typeof raw.cur === 'object' ? raw.cur : {};
  const curPat = typeof cur.pattern === 'string' && hasOwn(patIds, cur.pattern) ? patIds[cur.pattern] : null;
  prj.cur.pattern = curPat || prj.patterns[0].id;
  const curCh = chMap.find(([srcId]) => srcId === cur.channel);
  prj.cur.channel = curCh ? curCh[1].id : prj.channels[0].id;
  return prj;
}

/** solo jen pro jeden kanál (druhé kliknutí solo vypne) */
function toggleSolo(prj, ch) {
  const was = ch.solo;
  prj.channels.forEach((c) => (c.solo = false));
  ch.solo = !was;
}

/** rozparsuje a vyčistí projekt z JSON textu (nedůvěryhodný vstup) */
function fromJSON(txt) {
  return sanitize(JSON.parse(txt));
}
function toJSON(prj) {
  return JSON.stringify(prj, null, 1);
}

export {
  SCALES, LIMITS, PAT_LENS,
  newProject, demoProject, makeChannel, makePattern, patData, pattern, channel,
  addChannel, removeChannel, addPattern, clonePattern, clearPattern, removePattern,
  hasContentFrom, setPatternLen, randomize, sanitize, uid, fromJSON, toJSON, toggleSolo
};
