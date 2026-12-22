/* ============================================================
   MUSIC CREATOR — offline render do WAV
   Stejný engine, jen OfflineAudioContext: celá skladba se
   naplánuje dopředu a vyrenderuje rychleji než v reálném čase.
   ============================================================ */
import engine from './engine.js';
import T from './transport.js';
import { pattern } from './project.js';

export function encodeWav(buffer) {
  const chs = buffer.numberOfChannels;
  const len = buffer.length;
  const bytes = len * chs * 2;
  const ab = new ArrayBuffer(44 + bytes);
  const v = new DataView(ab);
  const str = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  str(0, 'RIFF');
  v.setUint32(4, 36 + bytes, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, chs, true);
  v.setUint32(24, buffer.sampleRate, true);
  v.setUint32(28, buffer.sampleRate * chs * 2, true);
  v.setUint16(32, chs * 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, bytes, true);
  const data = [];
  for (let c = 0; c < chs; c++) data.push(buffer.getChannelData(c));
  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < chs; c++) {
      let s = data[c][i];
      s = s < -1 ? -1 : s > 1 ? 1 : s;
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      off += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

/** bezpečný název souboru */
export const cleanName = (s, def) => (String(s || '').replace(/[^\w\-. ]+/g, '_').trim() || def).slice(0, 80);

/** vyrenderuje pattern (×loops) nebo celou skladbu */
export async function renderAudio(prj, mode, loops) {
  const sd = T.stepDur(prj);
  const one = T.loopLen(prj, mode);
  const total = one * Math.max(1, loops || 1);
  const sr = 44100;
  const seconds = total * sd + 2.6;
  if (seconds > 20 * 60) throw new Error('skladba je na export příliš dlouhá (max 20 min)');
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OAC) throw new Error('prohlížeč neumí offline render');
  const octx = new OAC(2, Math.ceil(seconds * sr), sr);
  const graph = engine.buildGraph(octx, prj, { offline: true });

  for (let i = 0; i < total; i++) {
    const g = i % one;
    const t = i * sd + T.swingOffset(prj, g) + 0.02;
    const evs = T.eventsAt(prj, mode, g, []);
    for (let k = 0; k < evs.length; k++) {
      const e = evs[k];
      engine.trigger(graph, e.ch, e.note, e.vel, t, e.dur);
    }
  }
  const buf = await octx.startRendering();
  return { buffer: buf, seconds: seconds };
}

export async function exportWav(prj, mode, loops) {
  const res = await renderAudio(prj, mode, loops);
  const base = cleanName(prj.name, 'music-creator');
  const suffix = mode === 'song' ? '' : ' - ' + cleanName(pattern(prj).name, 'pattern');
  download(encodeWav(res.buffer), base + suffix + '.wav');
  return res;
}
