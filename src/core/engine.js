/* ============================================================
 MUSIC CREATOR — audio engine
 Syntéza nástrojů, mixážní graf, efekty.
 Všechny funkce jsou "context-agnostic": stejný kód obslouží
 živý AudioContext i OfflineAudioContext (render do WAV).
 ============================================================ */

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
const noteName = (m) => NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
const isBlack = (m) => [1, 3, 6, 8, 10].indexOf(((m % 12) + 12) % 12) >= 0;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** konečné číslo v rozsahu, jinak výchozí hodnota — AudioParam s NaN/Infinity vyhodí výjimku */
const fin = (v, def, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def);
const hasOwn = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);

/* ---------- cache pomocných bufferů pro daný kontext ---------- */
const ctxCache = new WeakMap();
function cache(ctx) {
  let c = ctxCache.get(ctx);
  if (!c) { c = { drive: {}, ir: {} }; ctxCache.set(ctx, c); }
  return c;
}
function noiseBuffer(ctx) {
  const c = cache(ctx);
  if (c.noise) return c.noise;
  const len = Math.floor(ctx.sampleRate * 2);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  c.noise = b;
  return b;
}
function driveCurve(ctx, amount) {
  const key = Math.round(amount * 20);
  const c = cache(ctx);
  if (c.drive[key]) return c.drive[key];
  const k = 1 + (key / 20) * 24;
  const n = 1024, curve = new Float32Array(n), norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / norm;
  }
  c.drive[key] = curve;
  return curve;
}
function reverbIR(ctx, seconds, decay) {
  const key = Math.round(seconds * 10) + '_' + Math.round(decay * 10);
  const c = cache(ctx);
  if (c.ir[key]) return c.ir[key];
  if (Object.keys(c.ir).length >= 8) c.ir = {}; // ať tažení SIZE nehromadí megabajty bufferů
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // krátký "pre-delay" + exponenciální doznívání difuzního šumu
      const env = Math.pow(1 - t, decay) * (i < ctx.sampleRate * 0.012 ? t * 80 : 1);
      d[i] = (Math.random() * 2 - 1) * env;
    }
  }
  c.ir[key] = b;
  return b;
}

/** tvrdý ořez na ±0.95 — poslední pojistka na výstupu (sluch, reproduktory) */
let clipCache = null;
function clipCurve() {
  if (clipCache) return clipCache;
  const n = 2049, c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = clamp((i / (n - 1)) * 2 - 1, -0.95, 0.95);
  return (clipCache = c);
}

/* ---------- obálky a zdroje ---------- */
function decayEnv(ctx, t, peak, dur) {
  const g = ctx.createGain();
  const p = Math.max(0.0005, peak);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(p, t + 0.0015);
  g.gain.exponentialRampToValueAtTime(0.0005, t + Math.max(0.02, dur));
  return g;
}
function adsr(ctx, t, dur, p, peak) {
  const A = Math.max(0.001, p.a || 0.005),
    D = Math.max(0.005, p.d || 0.1),
    S = clamp(p.s === undefined ? 0.3 : p.s, 0, 1),
    R = Math.max(0.01, p.r || 0.2);
  const g = ctx.createGain();
  const pk = Math.max(0.0005, peak);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(pk, t + A);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, pk * S), t + A + D);
  const rel = t + Math.max(0.03, dur);
  if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(rel);
  else g.gain.setValueAtTime(Math.max(0.0002, pk * S), rel);
  g.gain.exponentialRampToValueAtTime(0.0002, rel + R);
  return { gain: g, end: rel + R + 0.03 };
}
function noiseSrc(ctx, t, dur) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer(ctx);
  s.loop = true;
  s.start(t, Math.random() * 1.5);
  s.stop(t + Math.max(0.02, dur) + 0.02);
  return s;
}

/* ---------- definice parametrů ---------- */
const spec = (key, label, min, max, def, step) => ({ key, label, min, max, def, step: step || 0 });
const choice = (key, label, options, def) => ({ key, label, type: 'choice', options, def });

const SYNTH_PARAMS = [
  choice('wave', 'Wave', ['sawtooth', 'square', 'sine', 'triangle'], 'sawtooth'),
  spec('oct', 'Oct', -2, 2, 0, 1),
  spec('detune', 'Detune', 0, 40, 8),
  spec('cutoff', 'Cutoff', 120, 14000, 2400),
  spec('reso', 'Reso', 0.1, 18, 4),
  spec('envAmt', 'Env>Cut', 0, 1, 0.5),
  spec('a', 'Attack', 0.001, 1.5, 0.01),
  spec('d', 'Decay', 0.01, 2, 0.2),
  spec('s', 'Sustain', 0, 1, 0.35),
  spec('r', 'Release', 0.01, 2.5, 0.25)
];
function synthParams(over) {
  over = over || {};
  return SYNTH_PARAMS.map((s) =>
    over[s.key] !== undefined ? Object.assign({}, s, { def: over[s.key] }) : s
  );
}

function synthTrigger(ctx, dest, p, t, note, vel, dur, opt) {
  opt = opt || {};
  const voices = opt.voices || 2;
  const base = midiToFreq(note + (p.oct | 0) * 12);
  const env = adsr(ctx, t, dur, p, vel * (opt.gain || 0.45));
  const filt = ctx.createBiquadFilter();
  filt.type = opt.filterType || 'lowpass';
  filt.Q.value = p.reso;
  const c0 = clamp(p.cutoff, 60, 16000);
  const cTop = clamp(c0 * (1 + 7 * p.envAmt), 60, 17000);
  filt.frequency.setValueAtTime(cTop, t);
  filt.frequency.exponentialRampToValueAtTime(c0, t + Math.max(0.03, p.d * 1.3));
  filt.connect(env.gain).connect(dest);
  for (let i = 0; i < voices; i++) {
    const o = ctx.createOscillator();
    o.type = p.wave || 'sawtooth';
    o.frequency.value = base;
    o.detune.value = voices > 1 ? (i - (voices - 1) / 2) * p.detune * 2 : 0;
    const vg = ctx.createGain();
    vg.gain.value = 1 / voices;
    o.connect(vg).connect(filt);
    o.start(t);
    o.stop(env.end);
  }
  if (opt.sub) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = base / 2;
    const g = ctx.createGain();
    g.gain.value = opt.sub;
    o.connect(g).connect(env.gain);
    o.start(t);
    o.stop(env.end);
  }
}

/* ---------- nástroje ---------- */
const INSTRUMENTS = {
  kick: {
    label: 'Kick', kind: 'drum', note: 36, color: '#ff6a4d',
    params: [spec('tune', 'Tune', 35, 95, 52), spec('decay', 'Decay', 0.06, 1.4, 0.44),
      spec('punch', 'Punch', 0, 1, 0.55), spec('click', 'Click', 0, 1, 0.3), spec('drive', 'Drive', 0, 1, 0.3)],
    trigger(ctx, dest, p, t, note, vel) {
      const f = p.tune * Math.pow(2, (note - 36) / 12);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * (1 + 3 * p.punch), t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.015 + 0.09 * p.punch);
      const g = decayEnv(ctx, t, vel * 0.95, p.decay);
      const sh = ctx.createWaveShaper();
      sh.curve = driveCurve(ctx, p.drive);
      sh.oversample = '2x';
      o.connect(g).connect(sh).connect(dest);
      o.start(t); o.stop(t + p.decay + 0.08);
      if (p.click > 0.01) {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.value = 1600;
        const ng = decayEnv(ctx, t, vel * p.click * 0.45, 0.03);
        noiseSrc(ctx, t, 0.04).connect(hp).connect(ng).connect(dest);
      }
    }
  },
  snare: {
    label: 'Snare', kind: 'drum', note: 38, color: '#ffbe4a',
    params: [spec('tune', 'Tune', 110, 420, 190), spec('decay', 'Decay', 0.05, 0.8, 0.2),
      spec('tone', 'Tone', 600, 7000, 2300), spec('noise', 'Noise', 0, 1, 0.8), spec('snap', 'Snap', 0, 1, 0.5)],
    trigger(ctx, dest, p, t, note, vel) {
      const f = p.tune * Math.pow(2, (note - 38) / 12);
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 0.68, t + p.decay * 0.7);
      o.connect(decayEnv(ctx, t, vel * 0.5, p.decay * 0.7)).connect(dest);
      o.start(t); o.stop(t + p.decay + 0.06);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = p.tone; bp.Q.value = 0.7;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 320;
      const nd = p.decay * (1 - 0.55 * p.snap) + 0.02;
      noiseSrc(ctx, t, nd).connect(bp).connect(hp)
        .connect(decayEnv(ctx, t, vel * p.noise * 0.8, nd)).connect(dest);
    }
  },
  clap: {
    label: 'Clap', kind: 'drum', note: 39, color: '#ffe066',
    params: [spec('tone', 'Tone', 700, 3500, 1500), spec('spread', 'Spread', 0, 1, 0.5),
      spec('decay', 'Decay', 0.08, 0.9, 0.3), spec('body', 'Body', 0, 1, 0.5)],
    trigger(ctx, dest, p, t, note, vel) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = p.tone * Math.pow(2, (note - 39) / 12);
      bp.Q.value = 1.6;
      bp.connect(dest);
      for (let i = 0; i < 3; i++) {
        const ot = t + i * (0.006 + p.spread * 0.016);
        noiseSrc(ctx, ot, 0.03).connect(decayEnv(ctx, ot, vel * 0.5, 0.028)).connect(bp);
      }
      const tt = t + 3 * (0.006 + p.spread * 0.016);
      noiseSrc(ctx, tt, p.decay).connect(decayEnv(ctx, tt, vel * (0.25 + p.body * 0.5), p.decay)).connect(bp);
    }
  },
  hat: {
    label: 'Hi-hat', kind: 'drum', note: 42, color: '#7de2ff',
    params: [spec('decay', 'Decay', 0.02, 0.9, 0.07), spec('tone', 'Tone', 3000, 13000, 8000),
      spec('metal', 'Metal', 0, 1, 0.5), spec('body', 'Body', 0, 1, 0.25)],
    trigger(ctx, dest, p, t, note, vel) {
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = p.tone * 0.55 * Math.pow(2, (note - 42) / 24);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = p.tone; bp.Q.value = 0.6 + p.metal * 6;
      const g = decayEnv(ctx, t, vel * 0.5, p.decay);
      noiseSrc(ctx, t, p.decay).connect(hp).connect(bp).connect(g).connect(dest);
      if (p.body > 0.02) {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = p.tone * 0.6;
        const og = decayEnv(ctx, t, vel * p.body * 0.08, p.decay * 0.6);
        o.connect(og).connect(bp);
        o.start(t); o.stop(t + p.decay + 0.05);
      }
    }
  },
  tom: {
    label: 'Tom', kind: 'drum', note: 45, color: '#ff8fb8',
    params: [spec('tune', 'Tune', 70, 400, 140), spec('decay', 'Decay', 0.08, 1.2, 0.35),
      spec('bend', 'Bend', 0, 1, 0.4), spec('noise', 'Noise', 0, 1, 0.15)],
    trigger(ctx, dest, p, t, note, vel) {
      const f = p.tune * Math.pow(2, (note - 45) / 12);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * (1 + p.bend), t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.06 + p.decay * 0.4);
      o.connect(decayEnv(ctx, t, vel * 0.8, p.decay)).connect(dest);
      o.start(t); o.stop(t + p.decay + 0.08);
      if (p.noise > 0.02) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = f * 4; bp.Q.value = 1;
        noiseSrc(ctx, t, p.decay * 0.5).connect(bp)
          .connect(decayEnv(ctx, t, vel * p.noise * 0.3, p.decay * 0.5)).connect(dest);
      }
    }
  },
  rim: {
    label: 'Rim / Click', kind: 'drum', note: 37, color: '#c8d0e0',
    params: [spec('tune', 'Tune', 200, 1600, 740), spec('decay', 'Decay', 0.01, 0.3, 0.05),
      spec('noise', 'Noise', 0, 1, 0.4)],
    trigger(ctx, dest, p, t, note, vel) {
      const f = p.tune * Math.pow(2, (note - 37) / 12);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 6;
      bp.connect(dest);
      [1, 1.47].forEach((r) => {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = f * r;
        o.connect(decayEnv(ctx, t, vel * 0.3, p.decay)).connect(bp);
        o.start(t); o.stop(t + p.decay + 0.04);
      });
      if (p.noise > 0.02)
        noiseSrc(ctx, t, p.decay).connect(decayEnv(ctx, t, vel * p.noise * 0.3, p.decay * 0.6)).connect(bp);
    }
  },
  zap: {
    label: 'Zap / FX', kind: 'drum', note: 60, color: '#b48cff',
    params: [spec('from', 'From', 80, 6000, 2400), spec('to', 'To', 40, 4000, 110),
      spec('decay', 'Decay', 0.05, 1.5, 0.3), choice('wave', 'Wave', ['sawtooth', 'square', 'sine', 'triangle'], 'sawtooth'),
      spec('drive', 'Drive', 0, 1, 0.2)],
    trigger(ctx, dest, p, t, note, vel) {
      const sh = Math.pow(2, (note - 60) / 12);
      const o = ctx.createOscillator();
      o.type = p.wave;
      o.frequency.setValueAtTime(Math.max(20, p.from * sh), t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, p.to * sh), t + p.decay);
      const ws = ctx.createWaveShaper();
      ws.curve = driveCurve(ctx, p.drive);
      o.connect(decayEnv(ctx, t, vel * 0.5, p.decay)).connect(ws).connect(dest);
      o.start(t); o.stop(t + p.decay + 0.05);
    }
  },
  bass: {
    label: 'Bass', kind: 'synth', note: 36, color: '#5ad1a0',
    params: synthParams({ wave: 'sawtooth', cutoff: 700, reso: 7, envAmt: 0.6, a: 0.004, d: 0.16, s: 0.25, r: 0.1, detune: 4 }),
    trigger(ctx, dest, p, t, n, v, d) { synthTrigger(ctx, dest, p, t, n, v, d, { voices: 2, sub: 0.5, gain: 0.5 }); }
  },
  lead: {
    label: 'Lead', kind: 'synth', note: 60, color: '#ff9f43',
    params: synthParams({ wave: 'sawtooth', cutoff: 3200, reso: 5, detune: 12, a: 0.008, d: 0.3, s: 0.4, r: 0.3 }),
    trigger(ctx, dest, p, t, n, v, d) { synthTrigger(ctx, dest, p, t, n, v, d, { voices: 3, gain: 0.34 }); }
  },
  pluck: {
    label: 'Pluck', kind: 'synth', note: 60, color: '#6ec7ff',
    params: synthParams({ wave: 'triangle', cutoff: 5200, reso: 2, envAmt: 0.8, a: 0.002, d: 0.14, s: 0, r: 0.14, detune: 6 }),
    trigger(ctx, dest, p, t, n, v, d) { synthTrigger(ctx, dest, p, t, n, v, d, { voices: 2, gain: 0.42 }); }
  },
  pad: {
    label: 'Pad', kind: 'synth', note: 60, color: '#9b8cff',
    params: synthParams({ wave: 'sawtooth', cutoff: 1600, reso: 2, envAmt: 0.3, a: 0.35, d: 0.6, s: 0.6, r: 1.1, detune: 18 }),
    trigger(ctx, dest, p, t, n, v, d) { synthTrigger(ctx, dest, p, t, n, v, d, { voices: 4, gain: 0.26 }); }
  },
  fm: {
    label: 'FM Keys', kind: 'synth', note: 60, color: '#ff7bd0',
    params: [spec('ratio', 'Ratio', 0.5, 8, 2, 0.25), spec('index', 'Index', 0, 14, 4),
      spec('oct', 'Oct', -2, 2, 0, 1), spec('a', 'Attack', 0.001, 1, 0.004),
      spec('d', 'Decay', 0.02, 2, 0.5), spec('s', 'Sustain', 0, 1, 0.18), spec('r', 'Release', 0.02, 3, 0.5)],
    trigger(ctx, dest, p, t, note, vel, dur) {
      const f = midiToFreq(note + (p.oct | 0) * 12);
      const car = ctx.createOscillator();
      car.type = 'sine'; car.frequency.value = f;
      const mod = ctx.createOscillator();
      mod.type = 'sine'; mod.frequency.value = f * p.ratio;
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(f * p.index, t);
      mg.gain.exponentialRampToValueAtTime(Math.max(1, f * p.index * 0.04), t + Math.max(0.05, p.d));
      mod.connect(mg).connect(car.frequency);
      const env = adsr(ctx, t, dur, p, vel * 0.45);
      car.connect(env.gain).connect(dest);
      car.start(t); mod.start(t);
      car.stop(env.end); mod.stop(env.end);
    }
  }
};

const INSTRUMENT_LIST = Object.keys(INSTRUMENTS);
/** bezpečné vyhledání nástroje (ignoruje zděděné klíče jako "toString") */
function instrument(id) {
  return typeof id === 'string' && hasOwn(INSTRUMENTS, id) ? INSTRUMENTS[id] : null;
}
const defCache = Object.create(null);
function instDefaults(id) {
  const inst = instrument(id);
  if (!inst) return {};
  if (!defCache[id]) {
    const o = {};
    inst.params.forEach((p) => (o[p.key] = p.def));
    defCache[id] = o;
  }
  return Object.assign({}, defCache[id]);
}
/** tečkovaná osmina podle tempa */
function dlyTime(prj) {
  return Math.min(1.9, (60 / fin(prj.bpm, 128, 40, 240)) * 0.75);
}

/* ---------- mixážní graf ---------- */
function levelOf(prj, ch) {
  const anySolo = prj.channels.some((c) => c.solo);
  if (ch.mute || (anySolo && !ch.solo)) return 0;
  const v = fin(ch.vol, 0.8, 0, 1);
  return v * v;
}

function buildGraph(ctx, prj, opts) {
  opts = opts || {};
  const master = ctx.createGain();
  master.gain.value = fin(prj.master, 0.8, 0, 1);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -8; comp.knee.value = 8; comp.ratio.value = 6;
  comp.attack.value = 0.004; comp.release.value = 0.14;
  // kompresor sám špičky nezastaví (attack 4 ms) -> za ním brickwall ořez
  const limiter = ctx.createWaveShaper();
  limiter.curve = clipCurve();
  master.connect(comp);
  comp.connect(limiter);
  limiter.connect(ctx.destination);

  let masterAn = null;
  if (!opts.offline) {
    masterAn = ctx.createAnalyser();
    masterAn.fftSize = 1024;
    limiter.connect(masterAn);
  }

  // reverb bus
  const revIn = ctx.createGain();
  const conv = ctx.createConvolver();
  conv.buffer = reverbIR(ctx, fin(prj.fx.revSize, 2.2, 0.4, 4), 2.4);
  const revHp = ctx.createBiquadFilter();
  revHp.type = 'highpass'; revHp.frequency.value = 220;
  const revOut = ctx.createGain();
  revOut.gain.value = 1;
  revIn.connect(revHp); revHp.connect(conv); conv.connect(revOut); revOut.connect(master);

  // delay bus (tečkovaná osmina)
  const dlyIn = ctx.createGain();
  const dly = ctx.createDelay(2);
  dly.delayTime.value = dlyTime(prj);
  const fb = ctx.createGain();
  fb.gain.value = fin(prj.fx.dlyFb, 0.34, 0, 0.85); // >= 1 = nekonečná zpětná vazba
  const dlf = ctx.createBiquadFilter();
  dlf.type = 'lowpass'; dlf.frequency.value = 3400;
  dlyIn.connect(dly); dly.connect(dlf); dlf.connect(fb); fb.connect(dly); dlf.connect(master);

  const chans = {};
  prj.channels.forEach((ch) => {
    const input = ctx.createGain();
    const vol = ctx.createGain();
    let pan = null;
    if (ctx.createStereoPanner) {
      pan = ctx.createStereoPanner();
      pan.pan.value = fin(ch.pan, 0, -1, 1);
      input.connect(pan); pan.connect(vol);
    } else input.connect(vol);
    vol.gain.value = levelOf(prj, ch);
    vol.connect(master);
    const sendRev = ctx.createGain();
    sendRev.gain.value = fin(ch.rev, 0, 0, 1);
    vol.connect(sendRev); sendRev.connect(revIn);
    const sendDly = ctx.createGain();
    sendDly.gain.value = fin(ch.dly, 0, 0, 1);
    vol.connect(sendDly); sendDly.connect(dlyIn);
    let an = null;
    if (!opts.offline) {
      an = ctx.createAnalyser();
      an.fftSize = 256;
      vol.connect(an);
    }
    chans[ch.id] = { input, pan, vol, sendRev, sendDly, an };
  });

  return { ctx, master, comp, limiter, masterAn, revIn, revHp, revOut, conv, dlyIn, dly, fb, chans, offline: !!opts.offline };
}

/* ---------- živý kontext ---------- */
let live = null;
const engine = {
  INSTRUMENTS, INSTRUMENT_LIST, instrument, instDefaults, midiToFreq, noteName, isBlack,
  buildGraph, levelOf,

  get live() { return live; },
  get ctx() { return live && live.ctx; },
  get graph() { return live && live.graph; },
  get supported() { return !!(window.AudioContext || window.webkitAudioContext); },

  /** vytvoří (nebo probudí) živý AudioContext; null = prohlížeč zvuk neumí */
  ensure(prj) {
    if (!live) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      let ctx;
      try {
        ctx = new AC({ latencyHint: 'interactive' });
      } catch (e) {
        console.warn('AudioContext se nepodařilo vytvořit', e);
        return null;
      }
      live = { ctx, graph: buildGraph(ctx, prj, {}) };
    }
    if (live.ctx.state === 'suspended') {
      const r = live.ctx.resume();
      if (r && r.catch) r.catch((e) => console.warn('resume', e));
    }
    return live;
  },
  /** přestaví graf (po změně kanálů); starý se odpojí až když nový úspěšně vznikne */
  rebuild(prj) {
    if (!live) return null; // graf vznikne při prvním ensure() s aktuálním projektem
    const g = buildGraph(live.ctx, prj, {});
    const old = live.graph;
    try { old.master.disconnect(); old.comp.disconnect(); old.limiter.disconnect(); } catch (e) {}
    live.graph = g;
    return live;
  },
  /** vymění jen impulsní odezvu reverbu, bez přestavby grafu (noty dál znějí) */
  updateReverb(prj) {
    if (!live) return;
    const g = live.graph;
    const conv = live.ctx.createConvolver();
    conv.buffer = reverbIR(live.ctx, fin(prj.fx.revSize, 2.2, 0.4, 4), 2.4);
    g.revHp.connect(conv);
    conv.connect(g.revOut);
    try { g.revHp.disconnect(g.conv); g.conv.disconnect(); } catch (e) {}
    g.conv = conv;
  },
  /** přenese hodnoty ze stavu do běžícího grafu */
  sync(prj) {
    if (!live) return;
    const g = live.graph, t = live.ctx.currentTime;
    g.master.gain.setTargetAtTime(fin(prj.master, 0.8, 0, 1), t, 0.01);
    g.fb.gain.setTargetAtTime(fin(prj.fx.dlyFb, 0.34, 0, 0.85), t, 0.01);
    g.dly.delayTime.setTargetAtTime(dlyTime(prj), t, 0.05);
    prj.channels.forEach((ch) => {
      const n = hasOwn(g.chans, ch.id) ? g.chans[ch.id] : null;
      if (!n) return;
      n.vol.gain.setTargetAtTime(levelOf(prj, ch), t, 0.01);
      if (n.pan) n.pan.pan.setTargetAtTime(fin(ch.pan, 0, -1, 1), t, 0.01);
      n.sendRev.gain.setTargetAtTime(fin(ch.rev, 0, 0, 1), t, 0.02);
      n.sendDly.gain.setTargetAtTime(fin(ch.dly, 0, 0, 1), t, 0.02);
    });
  },
  /** naplánuje jeden tón kanálu do daného grafu */
  trigger(graph, ch, note, vel, time, dur) {
    const inst = instrument(ch.inst);
    const node = hasOwn(graph.chans, ch.id) ? graph.chans[ch.id] : null;
    if (!inst || !node) return;
    if (!Number.isFinite(note) || !Number.isFinite(time)) return;
    try {
      const p = Object.assign(instDefaults(ch.inst), ch.params || {});
      inst.trigger(graph.ctx, node.input, p, Math.max(0, time), note,
        fin(vel, 0.8, 0.02, 1.2), fin(dur, 0.2, 0.03, 60));
    } catch (e) {
      console.warn('trigger', ch.inst, e);
    }
  },
  /** okamžité přehrání pro náhled (kliknutí na klávesu / krok) */
  preview(prj, ch, note, dur) {
    const l = this.ensure(prj);
    if (!l) return;
    this.trigger(l.graph, ch, note === undefined ? ch.note : note, 0.95, l.ctx.currentTime + 0.012, dur || 0.3);
  }
};

export default engine;
