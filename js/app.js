/* UI, tools and interaction. */
(function () {
  const { doc, prefs } = State;
  const $ = (s) => document.querySelector(s);
  const svg = $('#canvas');
  const FT = 0.3048;

  // ---------- units ----------
  const isM = () => prefs.units === 'm';
  const toDisp = (v) => (isM() ? v : v / FT);
  const fromDisp = (v) => (isM() ? v : v * FT);
  const fmt = (v) => toDisp(v).toFixed(2) + (isM() ? ' m' : ' ft');
  const fmtArea = (a) => areaDisp(a).toFixed(2) + (isM() ? ' m²' : ' ft²');
  const num = (v) => +toDisp(v).toFixed(2);
  const areaDisp = (a) => (isM() ? a : a / (FT * FT));
  const areaFrom = (a) => (isM() ? a : a * FT * FT);

  // ---------- view / interaction state ----------
  let tool = 'select';
  let sel = null; // {k:'item'|'wall'|'door', id}
  let view = { x: 40, y: 40, s: 40 };
  let drag = null;
  let wallStart = null;
  let rulerStart = null;
  let rpreview = null;
  let preview = null;
  let spaceDown = false;
  let measure = false; // measuring mode: layout locked, only rulers editable

  const CATALOG = [
    { name: 'TV table', w: 0.3, h: 1.2, color: '#c8b6a6' },
    { name: 'Sofa', w: 0.85, h: 1.2, color: '#e3c9a8' },
    { name: 'Bed', w: 1.2, h: 2.0, color: '#c9d6f0' },
    { name: 'Desk', w: 0.7, h: 1.0, color: '#d9c7a3' },
    { name: 'Closet', w: 0.6, h: 0.81, color: '#c8b6a6' },
    { name: 'Sofa (small)', w: 0.6, h: 1.0, color: '#e3c9a8' },
    { name: 'Table', w: 0.52, h: 0.9, shape: 'pill', color: '#d9c7a3' },
    { name: 'Toilet', w: 0.38, h: 0.7, shape: 'toilet', color: '#e8f1f4' },
    { name: 'Washing machine', w: 0.6, h: 0.55, color: '#dfe6ee' },
    { name: 'Divider (straight)', w: 1.06, h: 0.04, color: '#6f7f8a' },
    { name: 'Divider (rectangle)', w: 1.06, h: 0.4, color: '#cfd8dc' },
    { name: 'Divider (zig-zag)', w: 1.06, h: 0.12, shape: 'zigzag', color: '#6f7f8a' },
    { name: 'Rectangle (custom)', w: 1.2, h: 0.8, shape: 'box', color: '#e6e0d4' },
    { name: 'L-shape (custom)', w: 1.8, h: 1.4, shape: 'L', arm: 0.6, arm2: 0.6, color: '#d8cfe6' },
  ];

  const HINTS = {
    select: 'Drag items, walls, doors, red corners, or a perimeter edge to stretch it (other side follows if aspect or area is locked). Drag a "+" dot (edge middle) or double-click an edge/wall to add a corner; double-click a corner/joint to remove it. Drag empty space to pan.',
    wall: 'Click to start a wall, click again to place it (chains). Right-click / Esc to finish. Shift = straight.',
    ruler: 'Click two points to add a measurement. Snaps to corners, walls and edges; Shift = straight. Esc cancels; select a ruler to move or delete it.',
    door: 'Click on a wall or perimeter edge to place a door. Then F flips the swing (in/out), H flips the hinge side.',
  };

  // ---------- helpers ----------
  const world = (e) => {
    const r = svg.getBoundingClientRect();
    return { x: (e.clientX - r.left - view.x) / view.s, y: (e.clientY - r.top - view.y) / view.s };
  };
  const rad = (d) => (d * Math.PI) / 180;
  const getSel = () => {
    if (!sel) return null;
    const list = sel.k === 'item' ? doc.items : sel.k === 'wall' ? doc.walls : sel.k === 'ruler' ? doc.rulers : doc.doors;
    return list.find((x) => x.id === sel.id) || null;
  };

  function snapPoint(p, from, shift, edges, skipWall) {
    const R = 10 / view.s;
    // Shift: lock to horizontal/vertical from the start point first, then snap along that line.
    let axis = null;
    if (shift && from) {
      axis = Math.abs(p.x - from.x) >= Math.abs(p.y - from.y) ? 'h' : 'v';
      p = axis === 'h' ? { x: p.x, y: from.y } : { x: from.x, y: p.y };
    }
    const onLine = (pt) => (axis === 'h' ? { x: pt.x, y: from.y } : axis === 'v' ? { x: from.x, y: pt.y } : { x: pt.x, y: pt.y });
    let best = null, bd = R;
    const cands = doc.perimeter.slice();
    doc.walls.forEach((w) => cands.push(w.a, w.b));
    for (const c of cands) {
      const d = Geo.dist(p, c);
      if (d < bd) { bd = d; best = c; }
    }
    if (best) return onLine(best);
    if (edges) { // snap onto perimeter edges and other walls
      const segs = [];
      const P = doc.perimeter;
      if (P.length >= 3) P.forEach((a, i) => segs.push([a, P[(i + 1) % P.length]]));
      doc.walls.forEach((w) => { if (w.id !== skipWall) segs.push([w.a, w.b]); });
      let sb = null;
      for (const [a, b] of segs) {
        const r = Geo.nearestOnSeg(p, a, b);
        if (r.dist >= R || (sb && r.dist >= sb.dist)) continue;
        let pt = r.pt;
        if (axis) { // intersect the locked line with the segment
          const du = axis === 'h' ? b.y - a.y : b.x - a.x;
          if (Math.abs(du) < 1e-9) continue; // parallel to the line
          const t = ((axis === 'h' ? from.y - a.y : from.x - a.x)) / du;
          if (t < 0 || t > 1) continue;
          pt = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        }
        sb = { dist: r.dist, pt };
      }
      if (sb) return onLine(sb.pt);
    }
    const q = { x: p.x, y: p.y };
    const st = prefs.snap;
    if (st > 0) {
      if (axis !== 'v') q.x = Math.round(q.x / st) * st;
      if (axis !== 'h') q.y = Math.round(q.y / st) * st;
    }
    return q;
  }

  function findHost(p) {
    const R = Math.max(0.5, 14 / view.s);
    let best = null;
    const consider = (host, a, b) => {
      const r = Geo.nearestOnSeg(p, a, b);
      if (r.dist < R && (!best || r.dist < best.dist)) best = { host, t: r.t, dist: r.dist, len: Geo.dist(a, b) };
    };
    const P = doc.perimeter;
    if (P.length >= 3) P.forEach((a, i) => consider({ k: 'p', i }, a, P[(i + 1) % P.length]));
    doc.walls.forEach((w) => consider({ k: 'w', id: w.id }, w.a, w.b));
    return best;
  }

  // Make an item sit flush against the nearest wall face(s): zero gap, no overlap.
  function snapItemToWalls(it) {
    const R = Math.max(0.04, 10 / view.s); // capture distance only; the resulting gap is exactly 0
    const segs = [];
    const P = doc.perimeter;
    if (P.length >= 3) P.forEach((a, i) => segs.push({ a, b: P[(i + 1) % P.length], half: 0.035 }));
    doc.walls.forEach((w) => segs.push({ a: w.a, b: w.b, half: w.t / 2 }));
    const used = [];
    for (let pass = 0; pass < 2; pass++) {
      const poly = Walk.itemPolygon(it);
      let best = null;
      for (const sg of segs) {
        const L = Geo.dist(sg.a, sg.b);
        if (L < 1e-6) continue;
        const ux = (sg.b.x - sg.a.x) / L, uy = (sg.b.y - sg.a.y) / L;
        let nx = -uy, ny = ux;
        if (used.some((u) => Math.abs(u.x * nx + u.y * ny) > 0.9)) continue; // already snapped along this axis
        if ((it.x - sg.a.x) * nx + (it.y - sg.a.y) * ny < 0) { nx = -nx; ny = -ny; } // side the item is on
        let tmin = Infinity, tmax = -Infinity, gap = Infinity;
        for (const v of poly) {
          const t = (v.x - sg.a.x) * ux + (v.y - sg.a.y) * uy;
          tmin = Math.min(tmin, t); tmax = Math.max(tmax, t);
          gap = Math.min(gap, (v.x - sg.a.x) * nx + (v.y - sg.a.y) * ny - sg.half);
        }
        if (tmax < 0 || tmin > L) continue; // not alongside this wall
        if (gap > R || gap < -R) continue;
        if (!best || Math.abs(gap) < Math.abs(best.gap)) best = { gap, nx, ny };
      }
      if (!best) break;
      it.x -= best.gap * best.nx;
      it.y -= best.gap * best.ny;
      used.push({ x: best.nx, y: best.ny });
    }
  }

  // ---------- layout ops ----------
  function applyScale(sx, sy, ax, ay) {
    const bb = Geo.bbox(doc.perimeter);
    if (ax === undefined) ax = bb.minx;
    if (ay === undefined) ay = bb.miny;
    const sc = (p) => ({ x: ax + (p.x - ax) * sx, y: ay + (p.y - ay) * sy });
    doc.perimeter = doc.perimeter.map(sc);
    doc.walls.forEach((w) => { w.a = sc(w.a); w.b = sc(w.b); });
    doc.items.forEach((it) => { const q = sc(it); it.x = q.x; it.y = q.y; });
    (doc.rulers || []).forEach((r) => { r.a = sc(r.a); r.b = sc(r.b); });
  }

  // Drag a perimeter edge. Edges on the bounding box resize width/depth (the other
  // dimension follows when the aspect ratio is locked); other edges just move.
  function startEdgeDrag(i) {
    const P = doc.perimeter, a = P[i], b = P[(i + 1) % P.length];
    const bb = Geo.bbox(P), eps = 1e-6;
    let side = null;
    if (Math.abs(a.x - b.x) < eps) {
      if (Math.abs(a.x - bb.minx) < eps) side = 'left'; else if (Math.abs(a.x - bb.maxx) < eps) side = 'right';
    } else if (Math.abs(a.y - b.y) < eps) {
      if (Math.abs(a.y - bb.miny) < eps) side = 'top'; else if (Math.abs(a.y - bb.maxy) < eps) side = 'bottom';
    }
    return { type: 'pedge', i, side, bb, snapshot: JSON.stringify({ p: doc.perimeter, w: doc.walls, it: doc.items }) };
  }
  function moveEdgeDrag(d, p) {
    const o = JSON.parse(d.snapshot);
    doc.perimeter = o.p; doc.walls = o.w; doc.items = o.it;
    const st = prefs.snap || 0;
    const q = st ? { x: Math.round(p.x / st) * st, y: Math.round(p.y / st) * st } : p;
    const bb = d.bb;
    if (d.side) {
      const horiz = d.side === 'left' || d.side === 'right';
      const oldLen = horiz ? bb.w : bb.h;
      const pos = horiz ? q.x : q.y;
      const fixed = d.side === 'left' ? bb.maxx : d.side === 'right' ? bb.minx : d.side === 'top' ? bb.maxy : bb.miny;
      const len = Math.max(0.5, Math.abs(pos - fixed));
      const f = len / oldLen;
      const g = prefs.areaLocked ? 1 / f : prefs.ratioLocked ? f : 1; // area lock: other side compensates
      if (horiz) applyScale(f, g, fixed, (bb.miny + bb.maxy) / 2);
      else applyScale(g, f, (bb.minx + bb.maxx) / 2, fixed);
    } else {
      const P = doc.perimeter, a = P[d.i], b = P[(d.i + 1) % P.length];
      const len = Geo.dist(a, b) || 1;
      const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
      const t = (q.x - a.x) * nx + (q.y - a.y) * ny;
      P[d.i] = { x: a.x + nx * t, y: a.y + ny * t };
      P[(d.i + 1) % P.length] = { x: b.x + nx * t, y: b.y + ny * t };
    }
  }

  function flip(axis) {
    if (doc.perimeter.length < 3) return;
    State.checkpoint();
    const bb = Geo.bbox(doc.perimeter);
    const f = (p) => Geo.flipPoint(p, axis, bb);
    doc.perimeter = doc.perimeter.map(f);
    doc.walls.forEach((w) => { w.a = f(w.a); w.b = f(w.b); });
    doc.rulers.forEach((r) => { r.a = f(r.a); r.b = f(r.b); });
    doc.items.forEach((it) => {
      const q = f(it); it.x = q.x; it.y = q.y;
      it.rot = axis === 'h' ? 180 - it.rot : -it.rot;
    });
    doc.doors.forEach((d) => { d.swing = -d.swing; }); // mirrored host normal flips swing side
    State.notify();
  }

  function generate() {
    const area = areaFrom(parseFloat($('#areaIn').value));
    const ratio = parseFloat($('#ratioIn').value);
    if (!(area > 0) || !(ratio > 0)) return;
    if ((doc.walls.length || doc.doors.length) && !confirm('Generating a new perimeter removes existing walls and doors (items are kept). Continue?')) return;
    State.checkpoint();
    doc.perimeter = Geo.generate($('#shapeIn').value, area, ratio);
    doc.walls = [];
    doc.doors = [];
    sel = null;
    State.notify();
    fit();
  }

  function insertVertex(edge, t) {
    const P = doc.perimeter;
    const a = P[edge], b = P[(edge + 1) % P.length];
    const np = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    State.checkpoint();
    P.splice(edge + 1, 0, np);
    doc.doors.forEach((d) => {
      if (d.host.k !== 'p') return;
      if (d.host.i > edge) d.host.i++;
      else if (d.host.i === edge) {
        if (d.t < t) d.t = d.t / t;
        else { d.host.i = edge + 1; d.t = (d.t - t) / (1 - t); }
      }
    });
    State.notify();
  }

  // ----- wall joints -----
  const EPS = 0.005;
  const same = (p, q) => Math.abs(p.x - q.x) < EPS && Math.abs(p.y - q.y) < EPS;
  // other wall endpoints sitting on the same spot (so joined walls move together)
  function linkedEnds(wid, end) {
    const w = doc.walls.find((x) => x.id === wid);
    const out = [];
    doc.walls.forEach((o) => {
      if (o.id === wid) return;
      ['a', 'b'].forEach((e) => { if (same(o[e], w[end])) out.push({ id: o.id, end: e }); });
    });
    return out;
  }

  // Split a wall in two at parameter t. Returns the new wall (starting at the split point).
  function splitWall(id, t) {
    const w = doc.walls.find((x) => x.id === id);
    const p = { x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t };
    const nw = { id: State.id('w'), a: { ...p }, b: { ...w.b }, t: w.t };
    w.b = { ...p };
    doc.walls.push(nw);
    doc.doors.forEach((d) => {
      if (d.host.k !== 'w' || d.host.id !== id) return;
      if (d.t < t) d.t = d.t / t;
      else { d.host = { k: 'w', id: nw.id }; d.t = (d.t - t) / (1 - t); }
    });
    return nw;
  }

  // Merge the two walls that meet at point p into one straight wall.
  function mergeWallsAt(p) {
    const ends = [];
    doc.walls.forEach((w) => ['a', 'b'].forEach((e) => { if (same(w[e], p)) ends.push({ w, e }); }));
    if (ends.length !== 2 || ends[0].w === ends[1].w) return false;
    const [A, B] = ends;
    const LA = Geo.dist(A.w.a, A.w.b), LB = Geo.dist(B.w.a, B.w.b);
    if (LA + LB < 1e-6) return false;
    const aRev = A.e === 'a'; // A ran P -> far end, so it flips to run far end -> P
    const bRev = B.e === 'b'; // B ran far end -> P, so it flips to run P -> far end
    State.checkpoint();
    doc.doors.forEach((d) => {
      if (d.host.k !== 'w') return;
      if (d.host.id === A.w.id) {
        const dist = aRev ? (1 - d.t) * LA : d.t * LA;
        d.t = dist / (LA + LB);
        if (aRev) { d.swing = -d.swing; d.hinge = d.hinge ? 0 : 1; }
      } else if (d.host.id === B.w.id) {
        const dist = LA + (bRev ? (1 - d.t) * LB : d.t * LB);
        d.t = dist / (LA + LB);
        if (bRev) { d.swing = -d.swing; d.hinge = d.hinge ? 0 : 1; }
        d.host = { k: 'w', id: A.w.id };
      }
    });
    const far = (o) => ({ ...(o.e === 'a' ? o.w.b : o.w.a) });
    A.w.a = far(A); A.w.b = far(B);
    doc.walls = doc.walls.filter((x) => x.id !== B.w.id);
    sel = { k: 'wall', id: A.w.id };
    State.notify();
    return true;
  }

  function removeVertex(k) {
    const P = doc.perimeter;
    if (P.length <= 3) return;
    const n = P.length;
    State.checkpoint();
    P.splice(k, 1);
    const kept = [];
    doc.doors.forEach((d) => {
      if (d.host.k === 'p') {
        const j = d.host.i;
        if (j === k || j === (k - 1 + n) % n) return;
        if (j > k) d.host.i = j - 1;
      }
      kept.push(d);
    });
    doc.doors = kept;
    State.notify();
  }

  function addItem(c) {
    State.checkpoint();
    const r = svg.getBoundingClientRect();
    const st = prefs.snap || 0.01;
    const cx = (r.width / 2 - view.x) / view.s, cy = (r.height / 2 - view.y) / view.s;
    const it = {
      id: State.id('i'), name: c.name, label: c.name, shape: c.shape || 'rect',
      x: Math.round(cx / st) * st, y: Math.round(cy / st) * st, w: c.w, h: c.h, rot: 0, color: c.color,
      ...(c.shape === 'L' ? { arm: c.arm, arm2: c.arm2 || c.arm, mirror: false } : {}),
    };
    doc.items.push(it);
    sel = { k: 'item', id: it.id };
    setTool('select');
    State.notify();
  }

  function deleteSel() {
    const o = getSel();
    if (!o) return;
    State.checkpoint();
    if (sel.k === 'item') doc.items = doc.items.filter((x) => x.id !== sel.id);
    else if (sel.k === 'door') doc.doors = doc.doors.filter((x) => x.id !== sel.id);
    else if (sel.k === 'ruler') doc.rulers = doc.rulers.filter((x) => x.id !== sel.id);
    else if (sel.k === 'wall') {
      doc.walls = doc.walls.filter((x) => x.id !== sel.id);
      doc.doors = doc.doors.filter((d) => !(d.host.k === 'w' && d.host.id === sel.id));
    }
    sel = null;
    State.notify();
  }

  function duplicateSel() {
    if (!sel || sel.k !== 'item') return;
    const o = getSel();
    if (!o) return;
    State.checkpoint();
    const c = { ...o, id: State.id('i'), x: o.x + 0.3, y: o.y + 0.3 };
    doc.items.push(c);
    sel = { k: 'item', id: c.id };
    State.notify();
  }

  function fit() {
    const r = svg.getBoundingClientRect();
    const pts = doc.perimeter.slice();
    doc.items.forEach((it) => pts.push({ x: it.x - it.w, y: it.y - it.h }, { x: it.x + it.w, y: it.y + it.h }));
    if (!pts.length) { view = { x: 40, y: 40, s: 40 }; draw(); return; }
    const bb = Geo.bbox(pts);
    const m = 70;
    const s = Math.max(3, Math.min(400, Math.min((r.width - 2 * m) / Math.max(bb.w, 0.5), (r.height - 2 * m) / Math.max(bb.h, 0.5))));
    view = { s, x: (r.width - bb.w * s) / 2 - bb.minx * s, y: (r.height - bb.h * s) / 2 - bb.miny * s };
    draw();
  }

  // ---------- walkpath heat map ----------
  const HEAT_ALPHA = 0.62, NOGO_ALPHA = 110 / 255, FLOOR = [251, 250, 246];
  const tolK = () => 1 / (prefs.walkTol || 1); // stricter tolerance = thresholds scaled up
  let rev = 0, compCache = { rev: -1, v: null }, heatCache = { key: '', v: null };

  function heatData() {
    if (!prefs.walk) return null;
    if (compCache.rev !== rev) compCache = { rev, v: Walk.compute(doc) };
    const key = rev + '|' + prefs.walkTol;
    if (heatCache.key !== key) {
      const r = compCache.v;
      const k = tolK();
      let v = null;
      if (r) {
        const cv = document.createElement('canvas');
        cv.width = r.cols; cv.height = r.rows;
        const ctx = cv.getContext('2d');
        const img = ctx.createImageData(r.cols, r.rows);
        for (let i = 0; i < r.cw.length; i++) {
          const val = r.cw[i];
          if (val < 0) continue; // outside the perimeter or under furniture stays transparent
          const nogo = val / k < Walk.BLOCK_LIMIT;
          const c = nogo ? Walk.BLOCKED : Walk.color(val / k);
          img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2];
          img.data[i * 4 + 3] = nogo ? Math.round(NOGO_ALPHA * 255) : 255;
        }
        ctx.putImageData(img, 0, 0);
        v = { href: cv.toDataURL(), x: r.x, y: r.y, w: r.w, h: r.h, stats: Walk.stats(r, k) };
      }
      heatCache = { key, v };
      updateLegend();
    }
    return heatCache.v;
  }

  // Legend swatches are blended over the floor exactly as the map is, so the colours match.
  const blend = (c, a) => `rgb(${c.map((v, i) => Math.round(v * a + FLOOR[i] * (1 - a)))})`;

  function updateLegend() {
    const el = $('#walkLegend');
    $('#walkTol').classList.toggle('on', !!prefs.walk);
    el.classList.toggle('on', !!prefs.walk);
    if (!prefs.walk) return;
    const k = tolK();
    const tol = prefs.walkTol || 1;
    $('#walkTolVal').textContent = tol === 1 ? '(default)' : tol < 1 ? `(stricter ×${(1 / tol).toFixed(2)})` : `(more lenient ×${tol.toFixed(2)})`;
    const st = heatCache.v ? heatCache.v.stats : null;
    const edge = (i) => fmt(Walk.BANDS[i].max * k).replace(/ m$/, '').replace(/ ft$/, '');
    const unit = isM() ? 'm' : 'ft';
    const sub = Walk.BANDS.map((b, i) =>
      i === 0 ? `< ${edge(0)} ${unit}` : i === Walk.BANDS.length - 1 ? `≥ ${edge(i - 1)} ${unit}` : `${edge(i - 1)} – ${edge(i)} ${unit}`);
    const sw = Walk.BANDS.map((b, i) => (i === 0 ? blend(Walk.BLOCKED, HEAT_ALPHA * NOGO_ALPHA) : blend(Walk.color(Walk.MIDS[i]), HEAT_ALPHA)));
    const lo = Walk.STOPS[0][0], hi = Walk.STOPS[Walk.STOPS.length - 1][0];
    const grad = Walk.STOPS.map(([w, c]) => `${blend(c, HEAT_ALPHA)} ${Math.round(((w - lo) / (hi - lo)) * 100)}%`).join(', ');
    el.innerHTML = `<div class="bar" style="background:linear-gradient(90deg, ${grad})"></div>` +
      Walk.BANDS.map((b, i) => `<div class="lg"><span class="sw2" style="background:${sw[i]}"></span><span>${i === 0 ? 'No-go' : b.label} <small>${sub[i]}</small></span><small>${st ? Math.round(st[i] * 100) + '%' : ''}</small></div>`).join('') +
      '<p class="hint" style="margin-top:4px">% = share of open floor (excluding furniture). Widths are clear widths between obstacles.</p>';
  }

  // ---------- drawing ----------
  function draw() {
    const unit = isM() ? 1 : FT;
    const fine = unit / 10; // 10 cm (or 0.1 ft)
    const minor = unit;
    const major = unit * 5;
    const showFine = view.s * fine >= 5;
    const showMinor = view.s * minor >= 6;
    const pat = (id, step, col) => `<pattern id="${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse"><path d="M ${step} 0 H 0 V ${step}" fill="none" stroke="${col}" stroke-width="${1 / view.s}"/></pattern>`;
    let h = '<defs>' + pat('gf', fine, '#f1f2f5') + pat('gm', minor, '#e3e6ea') + pat('gM', major, '#cfd3d9') + '</defs>';
    h += `<g transform="translate(${view.x} ${view.y}) scale(${view.s})">`;
    const gr = (id) => `<rect x="-5000" y="-5000" width="10000" height="10000" fill="url(#${id})" pointer-events="none"/>`;
    if (showFine) h += gr('gf');
    if (showMinor) h += gr('gm');
    h += gr('gM');
    h += Render.scene(doc, { s: view.s, ui: true, sel, fmt, fmtArea, preview, rpreview, heat: heatData() });
    h += '</g>';
    svg.innerHTML = h;
    svg.classList.toggle('draw', tool !== 'select');
    svg.classList.toggle('pan', spaceDown);
    svg.classList.toggle('locked', measure);
  }

  function setStatus(text) { if (!measure) $('#status').textContent = text; }

  // ---------- pointer interaction ----------
  svg.addEventListener('pointerdown', (e) => {
    const p = world(e);
    if (e.button === 1 || (e.button === 0 && spaceDown)) {
      drag = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
      svg.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    if (e.button !== 0) return;

    if (tool === 'wall') {
      const q = snapPoint(p, wallStart, e.shiftKey, true);
      if (!wallStart) wallStart = q;
      else if (Geo.dist(wallStart, q) > 0.05) {
        State.checkpoint();
        doc.walls.push({ id: State.id('w'), a: wallStart, b: q, t: 0.07 });
        wallStart = q;
        State.notify();
      }
      preview = null;
      draw();
      return;
    }
    if (tool === 'ruler') {
      const q = snapPoint(p, rulerStart, e.shiftKey, true);
      if (!rulerStart) rulerStart = q;
      else {
        if (Geo.dist(rulerStart, q) > 0.01) {
          State.checkpoint();
          const r = { id: State.id('r'), a: rulerStart, b: q };
          doc.rulers.push(r);
          sel = { k: 'ruler', id: r.id };
          rulerStart = null; rpreview = null;
          setTool('select');
          State.notify();
          return;
        }
        rulerStart = null;
      }
      rpreview = null;
      draw();
      return;
    }
    if (tool === 'door') {
      const hit = findHost(p);
      if (hit) {
        State.checkpoint();
        const width = hit.host.k === 'p' ? 1.0 : 0.9; // entrance 1.0 m, room 0.9 m
        const d = { id: State.id('d'), host: hit.host, t: Geo.clampDoorT(hit.t, width, hit.len), w: width, swing: 1, hinge: 0 };
        doc.doors.push(d);
        sel = { k: 'door', id: d.id };
        setTool('select');
        State.notify();
      }
      return;
    }

    // select tool
    const el = e.target.closest ? e.target.closest('[data-k]') : null;
    const k = el && el.dataset.k;
    if (k === 'handle') {
      const it = doc.items.find((x) => x.id === sel.id);
      drag = { type: el.dataset.h, id: it.id, e: +el.dataset.e };
    } else if (k === 'vertex') {
      drag = { type: 'vertex', i: +el.dataset.i };
    } else if (k === 'pedge') {
      drag = startEdgeDrag(+el.dataset.i);
    } else if (k === 'pmid') {
      insertVertex(+el.dataset.i, 0.5); // adds the corner, then drag it
      drag = { type: 'vertex', i: +el.dataset.i + 1, cp: true };
    } else if (k === 'wmid') {
      State.checkpoint();
      const nw = splitWall(el.dataset.id, 0.5);
      State.notify();
      drag = { type: 'wallend', id: el.dataset.id, end: 'b', links: [{ id: nw.id, end: 'a' }], cp: true };
    } else if (k === 'wallend') {
      drag = { type: 'wallend', id: el.dataset.id, end: el.dataset.end, links: linkedEnds(el.dataset.id, el.dataset.end) };
    } else if (k === 'rulerend') {
      drag = { type: 'rulerend', id: el.dataset.id, end: el.dataset.end };
    } else if (k === 'ruler') {
      sel = { k: 'ruler', id: el.dataset.id };
      const r = getSel();
      drag = { type: 'ruler', id: r.id, p0: p, a0: { ...r.a }, b0: { ...r.b } };
    } else if (k === 'door') {
      sel = { k: 'door', id: el.dataset.id };
      drag = { type: 'door', id: sel.id };
    } else if (k === 'wall') {
      sel = { k: 'wall', id: el.dataset.id };
      const w = getSel();
      drag = { type: 'wall', id: w.id, p0: p, a0: { ...w.a }, b0: { ...w.b } };
    } else if (k === 'item') {
      sel = { k: 'item', id: el.dataset.id };
      const it = getSel();
      drag = { type: 'item', id: it.id, dx: p.x - it.x, dy: p.y - it.y };
    } else {
      sel = null;
      drag = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
    }
    svg.setPointerCapture(e.pointerId);
    draw();
    updateInspector(true);
  });

  svg.addEventListener('pointermove', (e) => {
    const p = world(e);
    setStatus(`${fmt(p.x)}, ${fmt(p.y)}`);
    if (!drag) {
      if (tool === 'ruler' && rulerStart) {
        rpreview = { a: rulerStart, b: snapPoint(p, rulerStart, e.shiftKey, true) };
        draw();
      }
      if (tool === 'wall' && wallStart) {
        preview = { a: wallStart, b: snapPoint(p, wallStart, e.shiftKey, true) };
        draw();
      }
      return;
    }
    if (drag.type === 'pan') {
      view.x = drag.vx + e.clientX - drag.sx;
      view.y = drag.vy + e.clientY - drag.sy;
      draw();
      return;
    }
    if (!drag.cp) { State.checkpoint(); drag.cp = true; }
    const q = snapPoint(p, null, false);
    if (drag.type === 'pedge') {
      moveEdgeDrag(drag, p);
    } else if (drag.type === 'vertex') {
      doc.perimeter[drag.i] = { x: q.x, y: q.y };
    } else if (drag.type === 'wallend') {
      const w = doc.walls.find((x) => x.id === drag.id);
      if (w) {
        const q2 = snapPoint(p, w[drag.end === 'a' ? 'b' : 'a'], e.shiftKey, true, w.id);
        w[drag.end] = q2;
        (drag.links || []).forEach((l) => { const o = doc.walls.find((x) => x.id === l.id); if (o) o[l.end] = { ...q2 }; });
      }
    } else if (drag.type === 'wall') {
      const w = doc.walls.find((x) => x.id === drag.id);
      const st = prefs.snap || 0;
      let dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
      if (st) { dx = Math.round(dx / st) * st; dy = Math.round(dy / st) * st; }
      w.a = { x: drag.a0.x + dx, y: drag.a0.y + dy };
      w.b = { x: drag.b0.x + dx, y: drag.b0.y + dy };
    } else if (drag.type === 'door') {
      const d = doc.doors.find((x) => x.id === drag.id);
      const seg = Geo.hostSeg(doc, d.host);
      if (seg) {
        const r = Geo.nearestOnSeg(p, seg.a, seg.b);
        d.t = Geo.clampDoorT(r.t, d.w, Geo.dist(seg.a, seg.b));
      }
    } else if (drag.type === 'rulerend') {
      const r = doc.rulers.find((x) => x.id === drag.id);
      if (r) r[drag.end] = snapPoint(p, r[drag.end === 'a' ? 'b' : 'a'], e.shiftKey, true);
    } else if (drag.type === 'ruler') {
      const r = doc.rulers.find((x) => x.id === drag.id);
      const st = prefs.snap || 0;
      let dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
      if (st) { dx = Math.round(dx / st) * st; dy = Math.round(dy / st) * st; }
      r.a = { x: drag.a0.x + dx, y: drag.a0.y + dy };
      r.b = { x: drag.b0.x + dx, y: drag.b0.y + dy };
    } else if (drag.type === 'item') {
      const it = doc.items.find((x) => x.id === drag.id);
      const st = prefs.snap || 0;
      let x = p.x - drag.dx, y = p.y - drag.dy;
      if (st) { x = Math.round(x / st) * st; y = Math.round(y / st) * st; }
      it.x = x; it.y = y;
      if (!e.altKey) snapItemToWalls(it); // hold Alt to place freely
    } else if (drag.type === 'rotate') {
      const it = doc.items.find((x) => x.id === drag.id);
      let a = (Math.atan2(p.y - it.y, p.x - it.x) * 180) / Math.PI + 90;
      const step = e.shiftKey ? 15 : 1;
      a = Math.round(a / step) * step;
      // magnetic snap to right angles (hold Alt to rotate freely)
      const r90 = Math.round(a / 90) * 90;
      if (!e.altKey && Math.abs(a - r90) <= 6) a = r90;
      it.rot = ((a % 360) + 360) % 360;
    } else if (drag.type === 'ledge') {
      const it = doc.items.find((x) => x.id === drag.id);
      const c = Math.cos(rad(-it.rot)), sn = Math.sin(rad(-it.rot));
      let lx = (p.x - it.x) * c - (p.y - it.y) * sn;
      const ly = (p.x - it.x) * sn + (p.y - it.y) * c;
      if (it.mirror) lx = -lx;
      const st = prefs.snap || 0.01, rd = (v) => Math.max(0.1, Math.round(v / st) * st);
      const x0 = -it.w / 2, y0 = -it.h / 2, x1 = it.w / 2, y1 = it.h / 2;
      const a = it.arm || 0.5, b = it.arm2 || it.arm || 0.5;
      let cx = 0, cy = 0;
      switch (drag.e) {
        case 0: { const nh = rd(y1 - ly); cy = ((y1 - nh) + y1) / 2; it.h = nh; break; }
        case 1: it.arm = Math.max(0.05, Math.min(Math.round((lx - x0) / st) * st, it.w - 0.05)); break;
        case 2: it.arm2 = Math.max(0.05, Math.min(Math.round((y1 - ly) / st) * st, it.h - 0.05)); break;
        case 3: { const nw = rd(lx - x0); cx = (x0 + (x0 + nw)) / 2; it.w = nw; break; }
        case 4: { const nh = rd(ly - y0); cy = (y0 + (y0 + nh)) / 2; it.h = nh; break; }
        case 5: { const nw = rd(x1 - lx); cx = ((x1 - nw) + x1) / 2; it.w = nw; break; }
      }
      if (it.shape === 'L') {
        it.arm = Math.min(it.arm || a, it.w - 0.05);
        it.arm2 = Math.min(it.arm2 || b, it.h - 0.05);
      }
      if (it.mirror) cx = -cx;
      const c2 = Math.cos(rad(it.rot)), s2 = Math.sin(rad(it.rot));
      it.x += cx * c2 - cy * s2;
      it.y += cx * s2 + cy * c2;
    } else if (drag.type === 'resize') {
      const it = doc.items.find((x) => x.id === drag.id);
      // pointer in item-local frame; top-left corner stays fixed
      const dx = p.x - it.x, dy = p.y - it.y;
      const c = Math.cos(rad(-it.rot)), s = Math.sin(rad(-it.rot));
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      const st = prefs.snap || 0.01;
      const nw = Math.max(0.1, Math.round((lx + it.w / 2) / st) * st);
      const nh = Math.max(0.1, Math.round((ly + it.h / 2) / st) * st);
      const cx = (nw - it.w) / 2, cy = (nh - it.h) / 2;
      const c2 = Math.cos(rad(it.rot)), s2 = Math.sin(rad(it.rot));
      it.x += cx * c2 - cy * s2;
      it.y += cx * s2 + cy * c2;
      it.w = nw; it.h = nh;
    }
    State.notify();
  });

  const endDrag = () => { drag = null; updateInspector(true); };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);

  svg.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (tool === 'wall') { wallStart = null; preview = null; draw(); }
    if (tool === 'ruler') { rulerStart = null; rpreview = null; draw(); }
  });

  svg.addEventListener('dblclick', (e) => {
    if (tool !== 'select' || measure) return;
    // Hit-test by geometry: pointer capture retargets the event to the svg itself.
    const p = world(e);
    const P = doc.perimeter;
    const vi = P.findIndex((v) => Geo.dist(p, v) < 9 / view.s);
    if (vi >= 0) { removeVertex(vi); return; }
    // wall joint: merge the two walls meeting there; wall body: add a joint
    for (const w of doc.walls) {
      for (const e of ['a', 'b']) if (Geo.dist(p, w[e]) < 9 / view.s && mergeWallsAt(w[e])) return;
    }
    let wb = null;
    for (const w of doc.walls) {
      const r = Geo.nearestOnSeg(p, w.a, w.b);
      if (r.dist < 8 / view.s && r.t > 0.02 && r.t < 0.98 && (!wb || r.dist < wb.dist)) wb = { id: w.id, t: r.t, dist: r.dist };
    }
    if (wb) { State.checkpoint(); splitWall(wb.id, wb.t); sel = { k: 'wall', id: wb.id }; State.notify(); return; }
    if (doc.items.some((it) => Math.hypot(p.x - it.x, p.y - it.y) < Math.max(it.w, it.h) / 2)) return;
    let best = null;
    P.forEach((a, i) => {
      const r = Geo.nearestOnSeg(p, a, P[(i + 1) % P.length]);
      if (r.dist < 12 / view.s && (!best || r.dist < best.dist)) best = { i, t: r.t, dist: r.dist };
    });
    if (best && best.t > 0.02 && best.t < 0.98) insertVertex(best.i, best.t);
  });

  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const f = Math.exp(-e.deltaY * 0.0015);
    const s = Math.max(3, Math.min(500, view.s * f));
    const k = s / view.s;
    view.x = mx - (mx - view.x) * k;
    view.y = my - (my - view.y) * k;
    view.s = s;
    draw();
  }, { passive: false });

  // ---------- keyboard ----------
  window.addEventListener('keydown', (e) => {
    const tag = e.target.tagName;
    const typing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
    if (e.code === 'Space' && !typing) { spaceDown = true; svg.classList.add('pan'); e.preventDefault(); return; }
    if (typing) return;
    const mod = e.ctrlKey || e.metaKey;
    if (measure) { // layout is locked: only ruler edits and tool switching are allowed
      const k = e.key.toLowerCase();
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (sel && sel.k === 'ruler') deleteSel(); return; }
      if (e.key === 'Escape') { rulerStart = null; rpreview = null; setTool('select'); return; }
      if (!mod && k === 'v') setTool('select');
      if (!mod && k === 'm') setTool('ruler');
      return;
    }
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? State.redo() : State.undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); State.redo(); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSel(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSel(); return; }
    if (e.key === 'Escape') { wallStart = null; preview = null; rulerStart = null; rpreview = null; setTool('select'); return; }
    if (e.key.toLowerCase() === 'r' && sel && sel.k === 'item') {
      const it = getSel();
      State.checkpoint();
      it.rot = (it.rot + (e.shiftKey ? -15 : 15) + 360) % 360;
      State.notify();
      return;
    }
    if (!mod && sel && sel.k === 'door' && ['f', 'h'].includes(e.key.toLowerCase())) {
      const d = getSel();
      State.checkpoint();
      if (e.key.toLowerCase() === 'f') d.swing = -d.swing; else d.hinge = d.hinge ? 0 : 1;
      State.notify();
      return;
    }
    if (!mod) {
      if (e.key.toLowerCase() === 'v') setTool('select');
      if (e.key.toLowerCase() === 'w') setTool('wall');
      if (e.key.toLowerCase() === 'd') setTool('door');
      if (e.key.toLowerCase() === 'm') setTool('ruler');
    }
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') { spaceDown = false; svg.classList.remove('pan'); } });

  // ---------- panel ----------
  function setTool(t) {
    if (measure && t !== 'select' && t !== 'ruler') return;
    tool = t;
    wallStart = null; preview = null; rulerStart = null; rpreview = null;
    document.querySelectorAll('.tool').forEach((b) => b.classList.toggle('active', b.dataset.tool === t));
    $('#toolHint').textContent = HINTS[t];
    draw();
  }
  document.querySelectorAll('.tool').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));

  function itemPreview(c) {
    const maxW = 110, maxH = 46;
    const tall = c.h > c.w; // draw the long side horizontally
    const pw = tall ? c.h : c.w, ph = tall ? c.w : c.h;
    const sc = Math.min(maxW / pw, maxH / ph, 60);
    const pad = 4 / sc;
    const it = { id: 'pv', label: '', shape: c.shape || 'rect', x: 0, y: 0, w: c.w, h: c.h, rot: tall ? 90 : 0, color: c.color, arm: c.arm, arm2: c.arm2 || c.arm, mirror: false };
    const inner = Render.scene({ perimeter: [], walls: [], doors: [], items: [it] }, { s: sc, ui: false });
    const w = pw + 2 * pad, h = ph + 2 * pad;
    // scene() emits a <mask> with a fixed id; harmless here, so strip it to avoid duplicate ids
    const body = inner.replace(/<mask[\s\S]*?<\/mask>/, '');
    return `<svg class="pv" xmlns="http://www.w3.org/2000/svg" viewBox="${-w / 2} ${-h / 2} ${w} ${h}" width="${Math.round(w * sc)}" height="${Math.round(h * sc)}">${body}</svg>`;
  }

  function buildPalette() {
    $('#palette').innerHTML = CATALOG.map((c, i) =>
      `<button data-i="${i}"><span class="pvbox">${itemPreview(c)}</span>${c.name}<small>${num(c.w)} × ${num(c.h)}</small></button>`).join('');
  }
  $('#palette').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) addItem(CATALOG[+b.dataset.i]);
  });

  function updatePerimeterPanel() {
    const bb = Geo.bbox(doc.perimeter);
    const has = doc.perimeter.length >= 3;
    $('#widthIn').value = has ? num(bb.w) : '';
    $('#depthIn').value = has ? num(bb.h) : '';
    $('#totalAreaIn').value = has ? +areaDisp(Geo.area(doc.perimeter)).toFixed(2) : '';
    if (has && document.activeElement !== $('#areaIn')) $('#areaIn').value = +areaDisp(Geo.area(doc.perimeter)).toFixed(2);
    $('#lockIn').checked = prefs.ratioLocked && !prefs.areaLocked;
    $('#areaLockIn').checked = !!prefs.areaLocked;
    $('#totalAreaIn').disabled = !!prefs.areaLocked;
    $('#unitsIn').value = prefs.units;
    $('#walkIn').checked = !!prefs.walk;
    $('#walkTolIn').value = prefs.walkTol || 1;
    $('#snapIn').value = String(prefs.snap);
    document.querySelectorAll('.areaUnit').forEach((s) => { s.textContent = isM() ? 'm²' : 'ft²'; });
  }

  function dimChange(which) {
    const bb = Geo.bbox(doc.perimeter);
    if (doc.perimeter.length < 3 || !bb.w || !bb.h) return;
    const v = fromDisp(parseFloat($(which === 'w' ? '#widthIn' : '#depthIn').value));
    if (!(v > 0.1)) { updatePerimeterPanel(); return; }
    State.checkpoint();
    const f = v / (which === 'w' ? bb.w : bb.h);
    if (prefs.areaLocked) which === 'w' ? applyScale(f, 1 / f) : applyScale(1 / f, f);
    else if (prefs.ratioLocked) applyScale(f, f);
    else which === 'w' ? applyScale(f, 1) : applyScale(1, f);
    State.notify();
  }
  $('#widthIn').addEventListener('change', () => dimChange('w'));
  $('#depthIn').addEventListener('change', () => dimChange('d'));
  $('#totalAreaIn').addEventListener('change', () => {
    const target = areaFrom(parseFloat($('#totalAreaIn').value));
    const cur = Geo.area(doc.perimeter);
    if (!(target > 0.5) || !cur) { updatePerimeterPanel(); return; }
    State.checkpoint();
    const f = Math.sqrt(target / cur);
    applyScale(f, f);
    State.notify();
  });
  $('#lockIn').addEventListener('change', (e) => { prefs.ratioLocked = e.target.checked; if (e.target.checked) prefs.areaLocked = false; State.notify(); });
  $('#areaLockIn').addEventListener('change', (e) => { prefs.areaLocked = e.target.checked; State.notify(); });
  $('#generateBtn').addEventListener('click', generate);
  $('#flipH').addEventListener('click', () => flip('h'));
  $('#flipV').addEventListener('click', () => flip('v'));
  $('#walkTolIn').addEventListener('input', (e) => { prefs.walkTol = parseFloat(e.target.value); State.notify(); updateLegend(); });
  $('#walkIn').addEventListener('change', (e) => { prefs.walk = e.target.checked; State.notify(); updateLegend(); });
  $('#unitsIn').addEventListener('change', (e) => {
    prefs.units = e.target.value;
    $('#areaIn').value = +areaDisp(areaFrom(parseFloat($('#areaIn').value) || 100)).toFixed(1);
    buildPalette();
    State.notify();
  });
  $('#snapIn').addEventListener('change', (e) => { prefs.snap = parseFloat(e.target.value); State.notify(); });
  $('#undoBtn').addEventListener('click', () => State.undo());
  $('#redoBtn').addEventListener('click', () => State.redo());
  $('#fitBtn').addEventListener('click', fit);
  $('#clearBtn').addEventListener('click', () => {
    if (!confirm('Clear the whole layout?')) return;
    State.checkpoint();
    doc.perimeter = []; doc.walls = []; doc.doors = []; doc.items = []; doc.rulers = [];
    sel = null;
    State.notify();
  });

  // ---------- inspector ----------
  const insp = $('#inspector');
  function updateInspector(force) {
    if (!force && insp.contains(document.activeElement)) return;
    const o = getSel();
    if (!o) { insp.innerHTML = '<p class="hint">Click an item, wall or door to edit it.</p>'; return; }
    const L = (label, f, v) => `<label>${label}<input type="number" step="any" data-f="${f}" value="${v}"></label>`;
    let h = '';
    if (sel.k === 'item') {
      h += `<div class="row"><label>Label<input type="text" data-f="label" value="${String(o.label || '').replace(/"/g, '&quot;')}"></label></div>`;
      h += `<div class="row">${L('Width', 'w', num(o.w))}${L('Depth', 'h', num(o.h))}</div>`;
      if (o.shape === 'L') h += `<div class="row">${L('Vertical arm', 'arm', num(o.arm))}${L('Horizontal arm', 'arm2', num(o.arm2 || o.arm))}</div><div class="row"><button data-a="mirror">Mirror</button></div>`;
      h += `<div class="row">${L('Rotation °', 'rot', Math.round(o.rot))}<label>Color<input type="color" data-f="color" value="${o.color}"></label></div>`;
      h += '<div class="row"><button data-a="rot">Rotate 90°</button><button data-a="dup">Duplicate</button><button data-a="del" class="danger">Delete</button></div>';
    } else if (sel.k === 'wall') {
      h += `<div class="row">${L('Thickness', 't', num(o.t))}<label>Length<input type="text" disabled value="${fmt(Geo.dist(o.a, o.b))}"></label></div>`;
      h += '<div class="row"><button data-a="del" class="danger">Delete wall</button></div>';
    } else if (sel.k === 'ruler') {
      h += `<div class="row"><label>Distance<input type="text" disabled value="${fmt(Geo.dist(o.a, o.b))}"></label></div>`;
      h += '<div class="row"><button data-a="del" class="danger">Delete ruler</button></div>';
    } else {
      const pre = [['Entrance', 1.0], ['Room', 0.9], ['Bathroom', 0.8], ['Utility/closet', 0.7]];
      h += `<div class="row">${L('Door width', 'w', num(o.w))}<label>Preset<select data-f="w" data-preset="1"><option value="">Custom</option>${pre.map(([n, v]) => `<option value="${num(v)}"${Math.abs(o.w - v) < 1e-6 ? ' selected' : ''}>${n} (${num(v)})</option>`).join('')}</select></label></div>`;
      h += '<div class="row"><button data-a="swing">Flip swing</button><button data-a="hinge">Flip hinge</button></div>';
      h += '<div class="row"><button data-a="del" class="danger">Delete door</button></div>';
    }
    insp.innerHTML = h;
  }
  insp.addEventListener('change', (e) => {
    const f = e.target.dataset.f, o = getSel();
    if (!f || !o || (e.target.dataset.preset && !e.target.value)) return;
    State.checkpoint();
    const v = e.target.value;
    if (f === 'label') o.label = v;
    else if (f === 'color') o.color = v;
    else if (f === 'rot') o.rot = ((parseFloat(v) || 0) % 360 + 360) % 360;
    else {
      const m = Math.max(0.05, fromDisp(parseFloat(v)) || 0.05);
      o[f] = m;
      if (o.shape === 'L') { o.arm = Math.min(o.arm, o.w - 0.05); o.arm2 = Math.min(o.arm2 || o.arm, o.h - 0.05); }
      if (sel.k === 'door') {
        const seg = Geo.hostSeg(doc, o.host);
        if (seg) o.t = Geo.clampDoorT(o.t, o.w, Geo.dist(seg.a, seg.b));
      }
    }
    State.notify();
    updateInspector(true);
  });
  insp.addEventListener('click', (e) => {
    const a = e.target.dataset.a, o = getSel();
    if (!a || !o) return;
    if (a === 'del') { deleteSel(); return; }
    if (a === 'dup') { duplicateSel(); return; }
    State.checkpoint();
    if (a === 'rot') o.rot = (o.rot + 90) % 360;
    if (a === 'mirror') o.mirror = !o.mirror;
    if (a === 'swing') o.swing = -o.swing;
    if (a === 'hinge') o.hinge = o.hinge ? 0 : 1;
    State.notify();
    updateInspector(true);
  });
  svg.addEventListener('dblclick', (e) => {
    const el = !measure && e.target.closest('[data-k="door"]');
    if (!el) return;
    const d = doc.doors.find((x) => x.id === el.dataset.id);
    State.checkpoint();
    d.swing = -d.swing;
    State.notify();
  });

  // ---------- files ----------
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  $('#exportJson').addEventListener('click', () => download('layout.json', new Blob([State.exportJSON()], { type: 'application/json' })));
  $('#importJson').addEventListener('click', () => $('#fileIn').click());
  $('#fileIn').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { State.importJSON(await f.text()); sel = null; buildPalette(); fit(); }
    catch (err) { alert('Could not import: ' + err.message); }
    e.target.value = '';
  });

  function exportSvgString() {
    const pts = doc.perimeter.slice();
    doc.items.forEach((it) => { const r = Math.hypot(it.w, it.h) / 2; pts.push({ x: it.x - r, y: it.y - r }, { x: it.x + r, y: it.y + r }); });
    doc.walls.forEach((w) => pts.push(w.a, w.b));
    const bb = Geo.bbox(pts);
    const m = 1.2, S = 60;
    const x = bb.minx - m, y = bb.miny - m, w = bb.w + 2 * m, h = bb.h + 2 * m;
    const inner = Render.scene(doc, { s: S, ui: false, fmt, fmtArea, heat: heatData() });
    return { w: w * S, h: h * S, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w * S}" height="${h * S}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>${inner}</svg>` };
  }
  $('#exportSvg').addEventListener('click', () => {
    if (!doc.perimeter.length) return;
    download('layout.svg', new Blob([exportSvgString().svg], { type: 'image/svg+xml' }));
  });
  $('#exportPng').addEventListener('click', () => {
    if (!doc.perimeter.length) return;
    const e = exportSvgString();
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = e.w; c.height = e.h;
      c.getContext('2d').drawImage(img, 0, 0);
      c.toBlob((b) => download('layout.png', b), 'image/png');
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(e.svg);
  });

  // ---------- measuring mode ----------
  function setMeasure(on) {
    measure = on;
    $('#measureIn').checked = on;
    ['#secPerimeter', '#secItems'].forEach((q) => { $(q).inert = on; });
    ['#undoBtn', '#redoBtn', '#clearBtn', '#importJson'].forEach((q) => { $(q).disabled = on; });
    document.querySelectorAll('.tool').forEach((b) => { if (b.dataset.tool === 'wall' || b.dataset.tool === 'door') b.disabled = on; });
    const st = $('#status');
    st.classList.toggle('measuring', on);
    if (on) {
      if (sel && sel.k !== 'ruler') sel = null;
      drag = null;
      if (tool !== 'select' && tool !== 'ruler') setTool('select'); // wall/door are unavailable; otherwise keep the current tool
      st.textContent = 'Measuring mode: layout locked, only rulers can be added or moved';
    } else {
      st.textContent = '';
      setTool('select');
    }
    draw();
    updateInspector(true);
  }
  $('#measureIn').addEventListener('change', (e) => setMeasure(e.target.checked));

  // ---------- collapsible sidebar sections ----------
  (function initCollapsible() {
    const KEY = 'room-layout-planner:collapsed';
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* ignore */ }
    document.querySelectorAll('#panel section').forEach((sec) => {
      const h = sec.querySelector(':scope > h2');
      if (!h) return;
      const name = h.textContent.trim();
      const apply = (c) => { sec.classList.toggle('collapsed', c); h.setAttribute('aria-expanded', String(!c)); };
      h.tabIndex = 0;
      h.setAttribute('role', 'button');
      apply(!!saved[name]);
      const toggle = () => {
        const c = !sec.classList.contains('collapsed');
        apply(c);
        saved[name] = c;
        try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* ignore */ }
      };
      h.addEventListener('click', toggle);
      h.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    });
  })();

  // ---------- init ----------
  State.subscribe(() => {
    rev++;
    if (sel && !getSel()) sel = null;
    draw();
    updatePerimeterPanel();
    updateInspector(false);
  });
  window.addEventListener('resize', draw);

  const restored = State.load();
  if (!restored) {
    doc.perimeter = Geo.generate('rect', 100, 1.5);
    State.notify();
  }
  $('#areaIn').value = +areaDisp(100).toFixed(1);
  buildPalette();
  setTool('select');
  updatePerimeterPanel();
  updateInspector(true);
  fit();
})();
