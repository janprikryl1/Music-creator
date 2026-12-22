import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import store from '../core/store.js';
import T from '../core/transport.js';

/** aktuální projekt; komponenta se překreslí při každé změně ve store */
export function useProject() {
  useSyncExternalStore(store.subscribe, store.getVersion);
  return store.project;
}

/** { playing, mode } z transportu */
export function useTransport() {
  return useSyncExternalStore((fn) => T.subscribe(fn), T.getSnapshot);
}

/**
 * Právě hrající globální krok (-1 = stojí). Hodnota se čte v rAF smyčce
 * a stav se mění jen když se krok opravdu posune (~8× za s při 128 BPM).
 */
export function useCurrentStep() {
  const [step, setStep] = useState(-1);
  useEffect(() => {
    let raf = 0, last = -2;
    const loop = () => {
      const s = T.currentStep();
      if (s !== last) { last = s; setStep(s); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return step;
}

/** spustí callback v každém snímku (pro VU metry apod. — bez Reactího stavu) */
export function useAnimationFrame(cb) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    let raf = 0;
    const loop = () => { ref.current(); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
}

/**
 * Nativní událost "change" (spouští se po potvrzení — Enter / blur / šipky),
 * na rozdíl od Reactího onChange, který jde při každém stisku klávesy.
 */
export function useNativeChange(ref, handler) {
  const h = useRef(handler);
  h.current = handler;
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fn = (e) => h.current(e);
    el.addEventListener('change', fn);
    return () => el.removeEventListener('change', fn);
  }, [ref]);
}

/** globální "kreslení tažením" (rack, playlist) — skončí puštěním myši kdekoli */
export function usePaintDrag() {
  const ref = useRef(null);
  useEffect(() => {
    const end = () => (ref.current = null);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, []);
  return ref;
}
