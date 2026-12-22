/* ============================================================
   SONORA STUDIO — nastavení nástroje vybraného kanálu
   ============================================================ */
import engine from '../../core/engine.js';
import store from '../../core/store.js';
import T from '../../core/transport.js';
import * as P from '../../core/project.js';
import { Knob, Select, Slider, fmtPct } from '../../ui/controls.jsx';
import { useProject } from '../../ui/hooks.js';

const DEFAULT_NAME = /^(Kick|Snare|Clap|Hi-hat|Tom|Rim|Zap|Bass|Lead|Pluck|Pad|FM Keys)/;
const NOTE_OPTIONS = Array.from({ length: 73 }, (_, i) => ({ value: 24 + i, label: engine.noteName(24 + i) }));
const INST_OPTIONS = engine.INSTRUMENT_LIST.map((id) => ({ value: id, label: engine.INSTRUMENTS[id].label }));

export default function InstrumentView() {
  const p = useProject();
  const ch = P.channel(p);
  const inst = engine.instrument(ch.inst);
  const params = Object.assign(engine.instDefaults(ch.inst), ch.params);

  const changeInst = (v) => store.update(() => {
    const d = engine.INSTRUMENTS[v];
    ch.inst = v;
    ch.params = {};
    ch.note = d.note;
    ch.color = d.color;
    if (DEFAULT_NAME.test(ch.name) || !ch.name) ch.name = d.label;
  });

  const setParam = (key, v) => {
    store.update(() => { ch.params[key] = v; });
    if (!T.playing) engine.preview(p, ch, ch.note, 0.4);
  };

  return (
    <>
      <div className="toolbar">
        <span className="tb-title">Nástroj: <b style={{ color: ch.color }}>{ch.name}</b></span>
        <span className="tb-hint">tahej knoby svisle · Shift = jemně · dvojklik = výchozí</span>
      </div>

      <div className="inst-top">
        <div className="field">
          <label>Nástroj</label>
          <Select options={INST_OPTIONS} value={ch.inst} onChange={changeInst} />
        </div>
        <div className="field">
          <label>Základní tón (step seq.)</label>
          <Select options={NOTE_OPTIONS} value={ch.note}
            onChange={(v) => { store.update(() => { ch.note = +v; }); engine.preview(p, ch); }} />
        </div>
        <div className="field">
          <label>Barva</label>
          <input type="color" value={ch.color} onChange={(e) => store.update(() => { ch.color = e.target.value; })} />
        </div>
        <button className="btn" onClick={() => engine.preview(p, ch, ch.note, 0.6)}>▶ Přehrát</button>
      </div>

      {/* key: po změně kanálu/nástroje nové knoby (správné výchozí hodnoty pro dvojklik) */}
      <div className="knob-grid" key={ch.id + ':' + ch.inst}>
        {(inst ? inst.params : []).map((sp) =>
          sp.type === 'choice' ? (
            <div className="field small" key={sp.key}>
              <label>{sp.label}</label>
              <Select options={sp.options} value={params[sp.key]} onChange={(v) => setParam(sp.key, v)} />
            </div>
          ) : (
            <Knob key={sp.key} label={sp.label} min={sp.min} max={sp.max} step={sp.step} size={46}
              value={params[sp.key]} def={sp.def} onChange={(v) => setParam(sp.key, v)} />
          )
        )}
      </div>

      <div className="inst-sends">
        {[['rev', 'Reverb send'], ['dly', 'Delay send']].map(([key, label]) => (
          <Slider key={key} label={label} min={0} max={1} value={ch[key]} format={fmtPct}
            onChange={(v) => store.update(() => { ch[key] = v; }, { audio: 'sync' })} />
        ))}
      </div>
    </>
  );
}
