import { useRef } from 'react';
import T from '../../core/transport.js';
import { useAnimationFrame, useTransport } from '../../ui/hooks.js';
import { togglePlay } from './playback.js';

/** pozice takt:doba:šestnáctina — text se mění přímo v DOM každý snímek */
function Position() {
  const ref = useRef(null);
  const last = useRef('');
  useAnimationFrame(() => {
    const step = T.currentStep();
    let txt = '001:1:1';
    if (step >= 0) {
      const b = Math.floor(step / 16) + 1, be = Math.floor((step % 16) / 4) + 1, tk = (step % 4) + 1;
      txt = String(b).padStart(3, '0') + ':' + be + ':' + tk;
    }
    if (txt !== last.current && ref.current) {
      last.current = txt;
      ref.current.textContent = txt;
    }
  });
  return <span className="pos mono" ref={ref}>001:1:1</span>;
}

export default function TransportControls() {
  const { playing, mode } = useTransport();
  return (
    <div className="group transport">
      <button className={'tp play' + (playing ? ' active' : '')} title="Přehrát / pauza (mezerník)" onClick={togglePlay}>
        {playing ? '❚❚' : '▶'}
      </button>
      <button className="tp" title="Stop" onClick={() => T.stop()}>■</button>
      <div className="segmented">
        {['pattern', 'song'].map((m) => (
          <button key={m} className={mode === m ? 'on' : ''} onClick={() => T.setMode(m)}>{m.toUpperCase()}</button>
        ))}
      </div>
      <Position />
    </div>
  );
}
