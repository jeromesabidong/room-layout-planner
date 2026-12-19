/* Document state, undo/redo and persistence. Document units are meters. */
import type { Doc, Prefs } from './types';

const KEY = 'room-layout-planner:v1';
const blank = (): Doc => ({ perimeter: [], walls: [], doors: [], items: [], rulers: [], nextId: 1 });

// `doc` and `prefs` keep a stable identity; their fields get replaced on undo/load.
const doc: Doc = blank();
const prefs: Prefs = { units: 'm', ratioLocked: true, snap: 0.01, walk: false, walkTol: 1 };
const past: string[] = [];
let future: string[] = [];
let version = 0;
let persist = false; // only write to localStorage once the user has allowed it
const subs = new Set<() => void>();

const snap = () => JSON.stringify(doc);
function setDoc(o: Partial<Doc> | null) {
  const b = blank() as unknown as Record<string, unknown>;
  const d = doc as unknown as Record<string, unknown>;
  for (const k in b) d[k] = o && (o as Record<string, unknown>)[k] !== undefined ? (o as Record<string, unknown>)[k] : b[k];
}
function checkpoint() {
  past.push(snap());
  if (past.length > 200) past.shift();
  future = [];
}
function undo() {
  if (!past.length) return false;
  future.push(snap());
  setDoc(JSON.parse(past.pop()!));
  notify();
  return true;
}
function redo() {
  if (!future.length) return false;
  past.push(snap());
  setDoc(JSON.parse(future.pop()!));
  notify();
  return true;
}
function subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }
function notify() { version++; save(); subs.forEach((f) => f()); }
function save() {
  if (!persist) return;
  try { localStorage.setItem(KEY, JSON.stringify({ doc, prefs })); } catch { /* storage unavailable */ }
}
function load() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (r && r.doc && Array.isArray(r.doc.perimeter)) {
      setDoc(r.doc);
      Object.assign(prefs, r.prefs);
      return true;
    }
  } catch { /* ignore corrupt data */ }
  return false;
}
function setPersist(on: boolean) {
  persist = on;
  if (on) save();
}
function clearSaved() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
function id(prefix: string) { return prefix + doc.nextId++; }
function exportJSON() {
  return JSON.stringify({ app: 'room-layout-planner', version: 1, units: prefs.units, doc }, null, 2);
}
function importJSON(text: string) {
  const o = JSON.parse(text);
  if (!o.doc || !Array.isArray(o.doc.perimeter)) throw new Error('Not a layout file');
  checkpoint();
  setDoc(o.doc);
  if (o.units) prefs.units = o.units;
  notify();
}
const canUndo = () => past.length > 0;
const canRedo = () => future.length > 0;
const getVersion = () => version;

export const State = { doc, prefs, checkpoint, undo, redo, subscribe, notify, load, id, exportJSON, importJSON, setPersist, clearSaved, canUndo, canRedo, getVersion };
