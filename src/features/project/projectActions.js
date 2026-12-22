import store from '../../core/store.js';
import T from '../../core/transport.js';
import * as P from '../../core/project.js';
import { cleanName, download, exportWav } from '../../core/wav.js';
import { toast } from '../../ui/toast.jsx';

/** vymění projekt (zastaví přehrávání); při chybě grafu zůstane původní */
export function loadProject(next, msg) {
  T.stop();
  if (!store.replace(next)) {
    toast('Projekt se nepodařilo spustit', 'err');
    return false;
  }
  if (msg) toast(msg);
  return true;
}

export function saveToFile() {
  const blob = new Blob([store.toJSON()], { type: 'application/json' });
  download(blob, (store.project.name || 'projekt').replace(/[^\w\-. ]+/g, '_') + '.music-creator.json');
  store.save();
}

export function saveToBrowser() {
  if (store.save()) toast('Uloženo do prohlížeče');
  else toast('Uložení do prohlížeče selhalo — použij Uložit (soubor)', 'err');
}

/** načte .music-creator.json z <input type=file>; obsah je nedůvěryhodný -> sanitize */
export function openFile(file) {
  if (!file) return;
  if (file.size > P.LIMITS.fileBytes) {
    toast('Soubor je příliš velký (max ' + (P.LIMITS.fileBytes >> 20) + ' MB)', 'err');
    return;
  }
  const r = new FileReader();
  r.onload = () => {
    let next;
    try {
      next = P.fromJSON(String(r.result));
    } catch (e) {
      console.warn('načtení projektu', e);
      toast('Soubor se nepodařilo načíst: ' + (e instanceof SyntaxError ? 'neplatný JSON' : e.message), 'err');
      return;
    }
    loadProject(next, 'Projekt načten: ' + next.name);
  };
  r.onerror = () => toast('Soubor se nepodařilo přečíst', 'err');
  r.readAsText(file);
}

export async function renderWav() {
  const mode = T.mode;
  try {
    const r = await exportWav(store.project, mode, mode === 'pattern' ? 4 : 1);
    toast('WAV hotov · ' + r.seconds.toFixed(1) + ' s');
  } catch (e) {
    console.error(e);
    toast('Export selhal: ' + e.message, 'err');
  }
}

export { cleanName };
