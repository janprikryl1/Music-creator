/* ============================================================
   MUSIC CREATOR — store projektu
   Jediné místo, kde se projekt mění. Každá změna jde přes
   update(): mutace -> synchronizace audio grafu -> autosave
   -> notifikace všech odběratelů (React komponent).
   Pohledy se tak už navzájem neznají a nesynchronizují ručně.
   ============================================================ */
import engine from './engine.js';
import * as P from './project.js';

const STORE_KEY = 'music-creator.project.v1';
/** klíč z doby, kdy se aplikace jmenovala Sonora Studio; jen pro načtení starších projektů */
const LEGACY_STORE_KEY = 'sonora.project.v1';
const listeners = new Set();
let project = null;
let version = 0;
/** zvyšuje se při výměně celého projektu (nový / demo / načtený soubor) */
let loadId = 0;
let saveTimer = null;
let lastSaveWarn = 0;

/** zavolá se, když automatické uložení selže (nastavuje UI vrstva) */
let onSaveError = null;

function emit() {
  version++;
  listeners.forEach((l) => l());
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (save()) return;
    const now = Date.now();
    if (now - lastSaveWarn > 30000 && onSaveError) {
      lastSaveWarn = now;
      onSaveError();
    }
  }, 600);
}

/** uloží do localStorage; vrací false, když to prohlížeč nedovolí (plno, soukromý režim…) */
function save() {
  if (!project) return false;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(project));
    return true;
  } catch (e) {
    console.warn('uložení do prohlížeče selhalo', e);
    return false;
  }
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY) ?? localStorage.getItem(LEGACY_STORE_KEY);
    if (raw) project = P.sanitize(JSON.parse(raw));
  } catch (e) {
    console.warn('autosave se nepovedlo načíst', e);
  }
  if (!project) project = P.demoProject();
  loadId++;
  emit();
  return project;
}

/**
 * Provede změnu projektu.
 * @param {(prj) => any} mutate  mutace (smí vrátit hodnotu, ta se vrátí volajícímu)
 * @param {{audio?: 'sync'|'rebuild'|false, save?: boolean}} opts
 *   audio: 'sync' přenese hodnoty do běžícího grafu, 'rebuild' graf přestaví (změna kanálů)
 */
function update(mutate, opts) {
  const o = opts || {};
  const res = mutate ? mutate(project) : undefined;
  if (o.audio === 'sync') engine.sync(project);
  else if (o.audio === 'rebuild') engine.rebuild(project);
  if (o.save !== false) scheduleSave();
  emit();
  return res;
}

/** vymění projekt; když se pro něj nepodaří postavit audio graf, vrátí původní */
function replace(next) {
  const prev = project;
  project = next;
  try {
    engine.rebuild(next);
  } catch (e) {
    console.error('rebuild', e);
    project = prev;
    try { engine.rebuild(prev); } catch (e2) { /* původní graf už stojí */ }
    return false;
  }
  loadId++;
  scheduleSave();
  emit();
  return true;
}

const store = {
  get project() { return project; },
  get version() { return version; },
  get loadId() { return loadId; },
  set onSaveError(fn) { onSaveError = fn; },

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  getVersion: () => version,

  load, save, update, replace,
  toJSON: () => P.toJSON(project),

  /* pohodlné selektory nad aktuálním projektem */
  pattern: (id) => P.pattern(project, id),
  channel: (id) => P.channel(project, id)
};

export default store;
