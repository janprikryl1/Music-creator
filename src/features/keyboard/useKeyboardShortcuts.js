import { useEffect, useRef } from 'react';
import engine from '../../core/engine.js';
import store from '../../core/store.js';
import * as P from '../../core/project.js';
import { togglePlay } from '../transport/playback.js';
import { saveToBrowser } from '../project/projectActions.js';

// podle fyzické pozice klávesy (ev.code), ne znaku — na české klávesnici dá
// řada čísel ě/š/č/ř/ž a Z/Y jsou prohozené
const KEYMAP = {
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11,
  KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20,
  KeyY: 21, Digit7: 22, KeyU: 23, KeyI: 24
};

/**
 * Globální zkratky: mezerník, Esc, Ctrl+S, Tab (další pohled) a hraní na klávesnici.
 * @param {{ nextView: () => void, closeHelp: () => void }} actions
 */
export default function useKeyboardShortcuts(actions) {
  const a = useRef(actions);
  a.current = actions;

  useEffect(() => {
    const held = {};
    const onDown = (ev) => {
      const tag = (ev.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'textarea' || ev.target.isContentEditable) return;
      if (ev.code === 'Space') { ev.preventDefault(); togglePlay(); return; }
      if (ev.key === 'Escape') { a.current.closeHelp(); return; }
      if ((ev.ctrlKey || ev.metaKey) && ev.code === 'KeyS') { ev.preventDefault(); saveToBrowser(); return; }
      // na tlačítku/odkazu nechat Tab běžné navigaci fokusem (ovládání klávesnicí)
      if (ev.key === 'Tab' && !ev.shiftKey && tag !== 'button' && tag !== 'a') {
        ev.preventDefault();
        a.current.nextView();
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const k = ev.code;
      if (Object.prototype.hasOwnProperty.call(KEYMAP, k) && !held[k]) {
        held[k] = true;
        const prj = store.project;
        const ch = P.channel(prj);
        const inst = engine.instrument(ch.inst);
        const base = inst && inst.kind === 'drum' ? ch.note : Math.round(ch.note / 12) * 12;
        engine.preview(prj, ch, base + KEYMAP[k], 0.45);
      }
    };
    const onUp = (ev) => delete held[ev.code];
    const onBlur = () => Object.keys(held).forEach((k) => delete held[k]);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);
}
