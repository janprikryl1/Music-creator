/* ============================================================
   SONORA STUDIO — krátká oznámení
   toast() se dá volat odkudkoli (i mimo komponenty),
   <Toasts/> je vykreslí.
   ============================================================ */
import { useSyncExternalStore } from 'react';

let items = [];
let seq = 0;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

export function toast(msg, kind) {
  const id = ++seq;
  items = [...items, { id, msg: String(msg), kind, out: false }];
  emit();
  setTimeout(() => {
    items = items.map((t) => (t.id === id ? { ...t, out: true } : t));
    emit();
  }, 2600);
  setTimeout(() => {
    items = items.filter((t) => t.id !== id);
    emit();
  }, 3100);
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function Toasts() {
  const list = useSyncExternalStore(subscribe, () => items);
  return (
    <div id="toasts">
      {list.map((t) => (
        <div key={t.id} className={'toast' + (t.kind ? ' ' + t.kind : '') + (t.out ? ' out' : '')}>{t.msg}</div>
      ))}
    </div>
  );
}
