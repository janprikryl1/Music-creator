/* ============================================================
   MUSIC CREATOR — playlist (skládání patternů do skladby)
   ============================================================ */
import store from '../../core/store.js';
import T from '../../core/transport.js';
import * as P from '../../core/project.js';
import { useCurrentStep, usePaintDrag, useProject } from '../../ui/hooks.js';
import { tooManyPatterns } from '../patterns/PatternControls.jsx';

const COLORS = ['#ff7a45', '#46d8c4', '#9b8cff', '#ffc24a', '#ff7bd0', '#6ec7ff'];

export default function Playlist() {
  const p = useProject();
  const step = useCurrentStep();
  const paint = usePaintDrag();
  const nowBar = step >= 0 && T.mode === 'song' ? Math.floor(step / 16) : -1;
  const bars = Array.from({ length: p.song.bars }, (_, b) => b);

  const rowOf = (pat) => (p.song.rows[pat.id] = p.song.rows[pat.id] || new Array(p.song.bars).fill(0));
  const setCell = (row, b, v) => {
    if (row[b] === v) return;
    store.update(() => { row[b] = v; });
  };

  return (
    <>
      <div className="toolbar">
        <span className="tb-title">Playlist</span>
        <span className="tb-hint">klikáním skládáš patterny do skladby · přehraj v režimu SONG</span>
      </div>
      <div className="pl-grid">
        <div className="pl-row head">
          <div className="pl-name" />
          <div className="pl-bars">
            {bars.map((b) => (
              <div key={b} className={'pl-cell num' + (b % 4 === 0 ? ' b4' : '') + (b === nowBar ? ' now' : '')}>
                {b % 4 === 0 ? b + 1 : ''}
              </div>
            ))}
          </div>
        </div>
        {p.patterns.map((pat, idx) => {
          const row = rowOf(pat);
          const color = COLORS[idx % COLORS.length];
          return (
            <div key={pat.id} className={'pl-row' + (pat.id === p.cur.pattern ? ' sel' : '')}>
              <button className="pl-name"
                onClick={() => store.update((prj) => { prj.cur.pattern = pat.id; }, { save: false })}
                onDoubleClick={() => {
                  const nv = prompt('Název patternu', pat.name);
                  if (nv && nv.trim()) store.update(() => { pat.name = nv.trim().slice(0, 20); });
                }}>{pat.name}</button>
              <div className="pl-bars">
                {bars.map((b) => (
                  <div
                    key={b}
                    className={'pl-cell' + (b % 4 === 0 ? ' b4' : '') + (row[b] ? ' on' : '') + (b === nowBar ? ' now' : '')}
                    style={row[b] ? { '--c': color } : undefined}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      paint.current = row[b] ? 0 : 1;
                      setCell(row, b, paint.current);
                    }}
                    onPointerOver={() => { if (paint.current !== null) setCell(row, b, paint.current); }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="pl-foot">
        <button className="btn ghost"
          onClick={() => { if (!store.update((prj) => P.addPattern(prj))) tooManyPatterns(); }}>+ Pattern</button>
        <button className="btn ghost danger" onClick={() => {
          const pat = P.pattern(p);
          if (confirm('Smazat „' + pat.name + '“?')) store.update((prj) => P.removePattern(prj, pat.id));
        }}>− Smazat pattern</button>
      </div>
    </>
  );
}
