/* Document state, undo/redo and persistence. Document units are meters. */
(function (g) {
  const KEY = 'room-layout-planner:v1';
  const blank = () => ({ perimeter: [], walls: [], doors: [], items: [], rulers: [], nextId: 1 });

  // `doc` and `prefs` keep a stable identity; their fields get replaced on undo/load.
  const doc = blank();
  const prefs = { units: 'm', ratioLocked: true, snap: 0.01, walk: false, walkTol: 1 };
  let past = [], future = [];
  const subs = [];

  const snap = () => JSON.stringify(doc);
  function setDoc(o) {
    const b = blank();
    for (const k in b) doc[k] = o && o[k] !== undefined ? o[k] : b[k];
  }
  function checkpoint() {
    past.push(snap());
    if (past.length > 200) past.shift();
    future = [];
  }
  function undo() {
    if (!past.length) return false;
    future.push(snap());
    setDoc(JSON.parse(past.pop()));
    notify();
    return true;
  }
  function redo() {
    if (!future.length) return false;
    past.push(snap());
    setDoc(JSON.parse(future.pop()));
    notify();
    return true;
  }
  function subscribe(f) { subs.push(f); }
  function notify() { subs.forEach((f) => f()); save(); }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ doc, prefs })); } catch (e) { /* storage unavailable */ }
  }
  function load() {
    try {
      const r = JSON.parse(localStorage.getItem(KEY));
      if (r && r.doc && Array.isArray(r.doc.perimeter)) {
        setDoc(r.doc);
        Object.assign(prefs, r.prefs);
        return true;
      }
    } catch (e) { /* ignore corrupt data */ }
    return false;
  }
  function id(prefix) { return prefix + doc.nextId++; }
  function exportJSON() {
    return JSON.stringify({ app: 'room-layout-planner', version: 1, units: prefs.units, doc }, null, 2);
  }
  function importJSON(text) {
    const o = JSON.parse(text);
    if (!o.doc || !Array.isArray(o.doc.perimeter)) throw new Error('Not a layout file');
    checkpoint();
    setDoc(o.doc);
    if (o.units) prefs.units = o.units;
    notify();
  }

  g.State = { doc, prefs, checkpoint, undo, redo, subscribe, notify, load, id, exportJSON, importJSON };
})(window);
