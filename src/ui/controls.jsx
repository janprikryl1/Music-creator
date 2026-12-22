/* ============================================================
   SONORA STUDIO — ovládací prvky (knob, fader, slider, select)
   Všechny jsou řízené (controlled): hodnotu dostanou zvenku
   a změnu hlásí přes onChange.
   ============================================================ */
import { useRef } from 'react';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function fmt(v, step) {
  if (step >= 1) return String(Math.round(v));
  if (Math.abs(v) >= 100) return v.toFixed(0);
  if (Math.abs(v) >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

export const fmtPan = (v) => (Math.abs(v) < 0.03 ? 'C' : (v < 0 ? 'L' : 'R') + Math.round(Math.abs(v) * 100));
export const fmtPct = (v) => Math.round(v * 100) + '%';

/** normalizace hodnoty + odeslání ven */
function useEmit(min, max, step, onChange) {
  return (nv) => {
    nv = +nv;
    if (!Number.isFinite(nv)) return;
    nv = clamp(nv, min, max);
    if (step) nv = Math.round(nv / step) * step;
    if (onChange) onChange(nv);
  };
}

/** pointer capture + move/up — společné pro všechny tažené prvky */
function capture(ev, onMove) {
  ev.preventDefault();
  const el = ev.currentTarget;
  el.setPointerCapture(ev.pointerId);
  const up = () => {
    el.removeEventListener('pointermove', onMove);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => el.removeEventListener(t, up));
  };
  el.addEventListener('pointermove', onMove);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => el.addEventListener(t, up));
}

/** otočný knob ovládaný tahem myši nahoru/dolů */
export function Knob({ min = 0, max = 1, value, step = 0, label = '', size = 38, format, def, onChange }) {
  const initial = useRef(value);
  const emit = useEmit(min, max, step, onChange);
  const dialRef = useRef(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  const f = (value - min) / (max - min) || 0;

  const onPointerDown = (ev) => {
    const y0 = ev.clientY, v0 = value;
    capture(ev, (e) => {
      const fine = e.shiftKey ? 0.22 : 1;
      emit(v0 + ((y0 - e.clientY) / 150) * (max - min) * fine);
    });
  };

  // wheel musí být non-passive, jinak nejde zabránit posunu stránky
  const setDial = (el) => {
    if (dialRef.current === el) return;
    if (dialRef.current && dialRef.current._wheel) dialRef.current.removeEventListener('wheel', dialRef.current._wheel);
    dialRef.current = el;
    if (el) {
      el._wheel = (ev) => {
        ev.preventDefault();
        emit(valueRef.current + ((ev.deltaY < 0 ? 1 : -1) * (max - min)) / 50);
      };
      el.addEventListener('wheel', el._wheel, { passive: false });
    }
  };

  return (
    <div className="knob">
      <div
        className="dial"
        ref={setDial}
        style={{
          width: size,
          height: size,
          background:
            'conic-gradient(from 215deg, var(--accent) 0deg ' + f * 250 + 'deg, var(--knob-track) ' +
            f * 250 + 'deg 250deg, transparent 250deg 360deg)'
        }}
        onPointerDown={onPointerDown}
        onDoubleClick={() => emit(def !== undefined ? def : initial.current)}
      >
        <div className="dial-in"><i style={{ transform: 'rotate(' + (-125 + f * 250) + 'deg)' }} /></div>
      </div>
      <div className="k-label">{label}</div>
      <div className="k-val mono">{format ? format(value) : fmt(value, step)}</div>
    </div>
  );
}

/** svislý fader pro mixpult */
export function Fader({ min = 0, max = 1, value, height = 130, def, onChange }) {
  const initial = useRef(value);
  const emit = useEmit(min, max, 0, onChange);
  const f = (value - min) / (max - min);
  const onPointerDown = (ev) => {
    const track = ev.currentTarget;
    const fromEvent = (e) => {
      const r = track.getBoundingClientRect();
      emit(min + (1 - (e.clientY - r.top) / r.height) * (max - min));
    };
    capture(ev, fromEvent);
    fromEvent(ev);
  };
  return (
    <div className="fader">
      <div
        className="f-track"
        style={{ height }}
        onPointerDown={onPointerDown}
        onDoubleClick={() => emit(def !== undefined ? def : initial.current)}
      >
        <div className="f-fill" style={{ height: f * 100 + '%' }} />
        <div className="f-cap" style={{ bottom: 'calc(' + f * 100 + '% - 6px)' }} />
      </div>
    </div>
  );
}

/** malý vodorovný slider (pan, sendy) */
export function Slider({ min = -1, max = 1, value, label = '', format, def, onChange }) {
  const initial = useRef(value);
  const emit = useEmit(min, max, 0, onChange);
  const f = (value - min) / (max - min);
  const onPointerDown = (ev) => {
    const track = ev.currentTarget;
    const fromEvent = (e) => {
      const r = track.getBoundingClientRect();
      emit(min + ((e.clientX - r.left) / r.width) * (max - min));
    };
    capture(ev, fromEvent);
    fromEvent(ev);
  };
  return (
    <div className="hsl">
      <span className="hsl-lab">{label}</span>
      <div
        className="hsl-track"
        onPointerDown={onPointerDown}
        onDoubleClick={() => emit(def !== undefined ? def : initial.current)}
      >
        <div className="hsl-dot" style={{ left: 'calc(' + f * 100 + '% - 5px)' }} />
      </div>
      <span className="hsl-val mono">{format ? format(value) : fmt(value, 0)}</span>
    </div>
  );
}

/** <select> z pole hodnot nebo {value, label} */
export function Select({ options, value, onChange, ...rest }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      {options.map((o) => {
        const v = o.value !== undefined ? o.value : o;
        return <option key={v} value={v}>{o.label !== undefined ? o.label : o}</option>;
      })}
    </select>
  );
}
