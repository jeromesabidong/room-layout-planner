// @ts-nocheck -- engine ported from the original vanilla app; typing the interaction code is follow-up work
/* Canvas editor: tools, pointer/keyboard interaction and layout operations.
 * Framework-agnostic: the React UI talks to it through the returned API and `ui` snapshot. */
import { Geo } from './geometry';
import { Walk } from './walkpath';
import { Render } from './render';
import * as Collide from './collision';
import { State } from './state';
import type { SelObj, Selection, Tool } from './types';

export const FT = 0.3048;
export const HEAT_ALPHA = 0.62, NOGO_ALPHA = 110 / 255, FLOOR = [251, 250, 246];

export interface UiSnapshot { tool: Tool; sel: Selection; multi: NonNullable<Selection>[]; measure: boolean; status: string; scale: number }

export function createEditor(svg: SVGSVGElement) {
  const { doc, prefs } = State;
  const ac = new AbortController();
  const listen = (t, type, fn, opts = {}) => t.addEventListener(type, fn, { ...opts, signal: ac.signal });

  // ---------- units ----------
  const isM = () => prefs.units === 'm';
  const toDisp = (v) => (isM() ? v : v / FT);
  const fromDisp = (v) => (isM() ? v : v * FT);
  const fmt = (v) => toDisp(v).toFixed(2) + (isM() ? ' m' : ' ft');
  const fmtArea = (a) => areaDisp(a).toFixed(2) + (isM() ? ' m²' : ' ft²');
  const areaDisp = (a) => (isM() ? a : a / (FT * FT));
  const areaFrom = (a) => (isM() ? a : a * FT * FT);

  // ---------- view / interaction state ----------
  let tool: Tool = 'select';
  let sel: Selection = null;
  let view = { x: 40, y: 40, s: 40 };
  let drag = null;
  let wallStart = null;
  let rulerStart = null;
  let rpreview = null;
  let preview = null;
  let spaceDown = false;
  let measure = false; // measuring mode: layout locked, only rulers editable
  let status = '';
  let multi: NonNullable<Selection>[] = []; // area-selection (items + rulers)
  let marquee = null; // {a,b} while dragging an area-select box

  let ui: UiSnapshot = { tool, sel, multi, measure, status, scale: view.s };
  const uiSubs = new Set<() => void>();
  function syncUi() {
    if (ui.tool === tool && ui.sel === sel && ui.multi === multi && ui.measure === measure && ui.status === status && ui.scale === view.s) return;
    ui = { tool, sel, multi, measure, status, scale: view.s };
    uiSubs.forEach((f) => f());
  }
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
    // furniture and rulers stay where they are: only the room (and its interior walls) is resized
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

  function generate(shape: string, dispArea: number, ratio: number) {
    const area = areaFrom(dispArea);
    if (!(area > 0) || !(ratio > 0)) return;
    State.checkpoint();
    doc.perimeter = Geo.generate(shape, area, ratio);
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
    Collide.placeFree(it, doc.items);
    doc.items.push(it);
    sel = { k: 'item', id: it.id };
    setTool('select');
    State.notify();
  }

  function deleteSel() {
    if (multi.length) {
      State.checkpoint();
      const has = (k, id) => multi.some((m) => m.k === k && m.id === id);
      doc.items = doc.items.filter((x) => !has('item', x.id));
      doc.rulers = doc.rulers.filter((x) => !has('ruler', x.id));
      multi = [];
      State.notify();
      return;
    }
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
    Collide.placeFree(c, doc.items);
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
    }
    return heatCache.v;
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
    h += Render.scene(doc, { s: view.s, ui: true, sel, multi, marquee, fmt, fmtArea, preview, rpreview, heat: heatData() });
    h += '</g>';
    svg.innerHTML = h;
    svg.classList.toggle('draw', tool !== 'select' && tool !== 'move');
    svg.classList.toggle('pan', spaceDown || tool === 'move');
    svg.classList.toggle('locked', measure);
    syncUi();
  }

  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  function notice(msg: string) {
    if (measure) return;
    status = msg; syncUi();
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { if (status === msg) { status = ''; syncUi(); } }, 2000);
  }
  const BLOCKED = "Blocked: furniture can't overlap";
  // Run an edit on `it`; undo it if it would make the item overlap something new.
  function guardEdit(it, edit) {
    const before = { ...it };
    edit();
    if (Collide.noNewOverlap(it, before, doc.items)) return true;
    Object.assign(it, before);
    return false;
  }

  function finishMarquee(m) {
    const x0 = Math.min(m.a.x, m.b.x), x1 = Math.max(m.a.x, m.b.x), y0 = Math.min(m.a.y, m.b.y), y1 = Math.max(m.a.y, m.b.y);
    const inside = (q) => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
    const picked = [];
    if (!measure) doc.items.forEach((it) => { if (Walk.itemParts(it).every((poly) => poly.every(inside))) picked.push({ k: 'item', id: it.id }); });
    doc.rulers.forEach((r) => { if (inside(r.a) && inside(r.b)) picked.push({ k: 'ruler', id: r.id }); });
    multi = picked; sel = null;
    notice(picked.length ? `${picked.length} selected` : 'Nothing inside the box');
  }

  // Move every area-selected item/ruler together; furniture slides around unselected furniture instead of overlapping it.
  function moveGroup(d, p) {
    const st = prefs.snap || 0;
    let dx = p.x - d.p0.x, dy = p.y - d.p0.y;
    if (st) { dx = Math.round(dx / st) * st; dy = Math.round(dy / st) * st; }
    const ids = new Set(d.items.map((o) => o.id));
    const moved = d.items.map((o) => doc.items.find((x) => x.id === o.id));
    const others = doc.items.filter((x) => !ids.has(x.id));
    const apply = (ax, ay) => {
      d.items.forEach((o, i) => { moved[i].x = o.x + ax; moved[i].y = o.y + ay; });
      d.rulers.forEach((o) => {
        const r = doc.rulers.find((x) => x.id === o.id);
        r.a = { x: o.a.x + ax, y: o.a.y + ay }; r.b = { x: o.b.x + ax, y: o.b.y + ay };
      });
    };
    const free = () => moved.every((it) => !Collide.overlaps(it, others));
    let cx = d.ax, cy = d.ay;
    const n = Math.min(400, Math.ceil(Math.hypot(dx - cx, dy - cy) / 0.04) + 2);
    for (let i = 0; i < n; i++) {
      const rx = dx - cx, ry = dy - cy, dist = Math.hypot(rx, ry);
      if (dist < 1e-6) break;
      const m = Math.min(0.04, dist) / dist, sx = rx * m, sy = ry * m;
      let ok = false;
      for (const [tx, ty] of [[sx, sy], [sx, 0], [0, sy]]) {
        apply(cx + tx, cy + ty);
        if (free()) { cx += tx; cy += ty; ok = true; break; }
      }
      if (!ok) break;
    }
    d.ax = cx; d.ay = cy;
    apply(cx, cy);
  }

  function setStatus(text: string) { if (!measure) { status = text; syncUi(); } }

  listen(svg, 'pointerdown', (e) => {
    const p = world(e);
    if (e.button === 1 || (e.button === 0 && spaceDown)) {
      drag = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
      svg.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    if (e.button !== 0) return;

    if (tool === 'move') { // hand tool: only ever pans
      drag = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
      svg.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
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
    const inMulti = (k === 'item' || k === 'ruler') && multi.some((m) => m.k === k && m.id === el.dataset.id);
    if (!inMulti && multi.length) multi = [];
    if (inMulti) {
      sel = null;
      drag = {
        type: 'group', p0: p, ax: 0, ay: 0,
        items: multi.filter((m) => m.k === 'item').map((m) => { const it = doc.items.find((x) => x.id === m.id); return { id: it.id, x: it.x, y: it.y }; }),
        rulers: multi.filter((m) => m.k === 'ruler').map((m) => { const r = doc.rulers.find((x) => x.id === m.id); return { id: r.id, a: { ...r.a }, b: { ...r.b } }; }),
      };
    } else if (k === 'handle') {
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
    } else { // empty space: start a highlight box
      sel = null;
      marquee = { a: p, b: p };
      drag = { type: 'marquee', a: p, sx: e.clientX, sy: e.clientY };
    }
    svg.setPointerCapture(e.pointerId);
    draw();
  });

  listen(svg, 'pointermove', (e) => {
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
    if (drag.type === 'marquee') { marquee = { a: drag.a, b: p }; draw(); return; }
    if (!drag.cp) { State.checkpoint(); drag.cp = true; }
    const guarded = ['rotate', 'ledge', 'resize'].includes(drag.type) ? doc.items.find((x) => x.id === drag.id) : null;
    const guardBefore = guarded ? { ...guarded } : null;
    const q = snapPoint(p, null, false);
    if (drag.type === 'group') {
      moveGroup(drag, p);
    } else if (drag.type === 'pedge') {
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
      const px = it.x, py = it.y;
      it.x = x; it.y = y;
      if (!e.altKey) snapItemToWalls(it); // hold Alt to place freely
      const tx = it.x, ty = it.y;
      it.x = px; it.y = py;
      Collide.moveToward(it, tx, ty, doc.items); // slides along other furniture instead of overlapping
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
    if (guarded && !Collide.noNewOverlap(guarded, guardBefore, doc.items)) Object.assign(guarded, guardBefore); // stop at the obstacle
    State.notify();
  });

  const endDrag = (e) => {
    if (drag && drag.type === 'marquee') {
      const moved = e && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) >= 4;
      const m = marquee;
      marquee = null; drag = null;
      if (moved && m) finishMarquee(m);
      setTool('select');
      return;
    }
    drag = null; syncUi();
  };
  listen(svg, 'pointerup', endDrag);
  listen(svg, 'pointercancel', endDrag);

  listen(svg, 'contextmenu', (e) => {
    e.preventDefault();
    if (tool === 'wall') { wallStart = null; preview = null; draw(); }
    if (tool === 'ruler') { rulerStart = null; rpreview = null; draw(); }
  });

  listen(svg, 'dblclick', (e) => {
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

  listen(svg, 'dblclick', (e) => {
    const el = !measure && e.target.closest('[data-k="door"]');
    if (!el) return;
    const d = doc.doors.find((x) => x.id === el.dataset.id);
    State.checkpoint();
    d.swing = -d.swing;
    State.notify();
  });

  listen(svg, 'wheel', (e) => {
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
  const onKeyDown = (e: KeyboardEvent) => {
    if (document.querySelector('[role="dialog"]')) return;
    const tag = (e.target as HTMLElement).tagName;
    const typing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (e.target as HTMLElement).isContentEditable;
    if (e.code === 'Space' && !typing) { spaceDown = true; svg.classList.add('pan'); e.preventDefault(); return; }
    if (typing) return;
    const mod = e.ctrlKey || e.metaKey;
    if (measure) { // layout is locked: only ruler edits and tool switching are allowed
      const k = e.key.toLowerCase();
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (multi.length || (sel && sel.k === 'ruler')) deleteSel(); return; }
      if (e.key === 'Escape') { rulerStart = null; rpreview = null; multi = []; setTool('select'); return; }
      if (!mod && k === 'h') setTool('move');
      if (!mod && k === 'v') setTool('select');
      if (!mod && k === 'm') setTool('ruler');
      return;
    }
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? State.redo() : State.undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); State.redo(); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSel(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSel(); return; }
    if (e.key === 'Escape') { wallStart = null; preview = null; rulerStart = null; rpreview = null; multi = []; setTool('select'); return; }
    if (e.key.toLowerCase() === 'r' && sel && sel.k === 'item') {
      const it = getSel();
      State.checkpoint();
      if (!guardEdit(it, () => { it.rot = (it.rot + (e.shiftKey ? -15 : 15) + 360) % 360; })) notice(BLOCKED);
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
      if (e.key.toLowerCase() === 'h') setTool('move');
      if (e.key.toLowerCase() === 'w') setTool('wall');
      if (e.key.toLowerCase() === 'd') setTool('door');
      if (e.key.toLowerCase() === 'm') setTool('ruler');
    }
  };
  listen(window, 'keydown', onKeyDown);
  listen(window, 'keyup', (e) => { if (e.code === 'Space') { spaceDown = false; if (tool !== 'move') svg.classList.remove('pan'); } });

  // ---------- tool / mode ----------
  function setTool(t: Tool) {
    if (measure && t !== 'select' && t !== 'ruler' && t !== 'move') return;
    tool = t;
    marquee = null;
    if (t !== 'select' && multi.length) multi = [];
    wallStart = null; preview = null; rulerStart = null; rpreview = null;
    draw();
  }

  function setMeasure(on: boolean) {
    measure = on;
    if (on) {
      if (sel && sel.k !== 'ruler') sel = null;
      drag = null;
      multi = multi.filter((m) => m.k === 'ruler');
      if (tool !== 'select' && tool !== 'ruler' && tool !== 'move') setTool('select');
      status = 'Measuring mode: layout locked, only rulers can be added or moved';
    } else {
      status = '';
      setTool('select');
    }
    draw();
  }

  // ---------- panel-facing operations ----------
  function dimChange(which: 'w' | 'd', dispValue: number) {
    const bb = Geo.bbox(doc.perimeter);
    if (doc.perimeter.length < 3 || !bb.w || !bb.h) return;
    const v = fromDisp(dispValue);
    if (!(v > 0.1)) { State.notify(); return; }
    State.checkpoint();
    const f = v / (which === 'w' ? bb.w : bb.h);
    if (prefs.areaLocked) which === 'w' ? applyScale(f, 1 / f) : applyScale(1 / f, f);
    else if (prefs.ratioLocked) applyScale(f, f);
    else which === 'w' ? applyScale(f, 1) : applyScale(1, f);
    State.notify();
  }
  function setTotalArea(dispValue: number) {
    const target = areaFrom(dispValue);
    const cur = Geo.area(doc.perimeter);
    if (!(target > 0.5) || !cur) { State.notify(); return; }
    State.checkpoint();
    const f = Math.sqrt(target / cur);
    applyScale(f, f);
    State.notify();
  }
  function clearAll() {
    State.checkpoint();
    doc.perimeter = []; doc.walls = []; doc.doors = []; doc.items = []; doc.rulers = [];
    sel = null;
    State.notify();
  }
  function setField(f: string, v: string) {
    const o = getSel();
    if (!o) return;
    State.checkpoint();
    const apply = () => {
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
    };
    if (sel.k === 'item') { if (!guardEdit(o, apply)) notice(BLOCKED); } else apply();
    State.notify();
  }
  function action(a: string) {
    const o = getSel();
    if (!o) return;
    if (a === 'del') { deleteSel(); return; }
    if (a === 'dup') { duplicateSel(); return; }
    State.checkpoint();
    if (a === 'rot' && !guardEdit(o, () => { o.rot = (o.rot + 90) % 360; })) notice(BLOCKED);
    if (a === 'mirror' && !guardEdit(o, () => { o.mirror = !o.mirror; })) notice(BLOCKED);
    if (a === 'swing') o.swing = -o.swing;
    if (a === 'hinge') o.hinge = o.hinge ? 0 : 1;
    State.notify();
  }

  // ---------- files ----------
  function download(name: string, blob: Blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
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
  const exportJson = () => download('layout.json', new Blob([State.exportJSON()], { type: 'application/json' }));
  const exportSvg = () => {
    if (!doc.perimeter.length) return;
    download('layout.svg', new Blob([exportSvgString().svg], { type: 'image/svg+xml' }));
  };
  const exportPng = () => {
    if (!doc.perimeter.length) return;
    const e = exportSvgString();
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = e.w; c.height = e.h;
      c.getContext('2d').drawImage(img, 0, 0);
      c.toBlob((b) => b && download('layout.png', b), 'image/png');
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(e.svg);
  };
  async function importJson(file: File) {
    State.importJSON(await file.text());
    sel = null;
    fit();
  }

  // ---------- lifecycle ----------
  const unsub = State.subscribe(() => {
    rev++;
    if (sel && !getSel()) sel = null;
    if (multi.length) {
      const alive = multi.filter((m) => (m.k === 'item' ? doc.items : doc.rulers).some((x) => x.id === m.id));
      if (alive.length !== multi.length) multi = alive;
    }
    draw();
  });
  // redraw whenever the canvas changes size (window resize, sidebar toggled)
  const ro = new ResizeObserver(() => draw());
  ro.observe(svg);

  /** Call after State.load(): seeds a default room when nothing was restored. */
  function init(restored: boolean) {
    if (!restored && !doc.perimeter.length) {
      doc.perimeter = Geo.generate('rect', 100, 1.5);
      State.notify();
    }
    setTool('select');
    fit();
  }

  // The listeners above/below are attached to `svg` and `window`; the owner calls destroy() on unmount.
  function destroy() {
    ac.abort();
    ro.disconnect();
    unsub();
  }

  return {
    init, destroy, draw, fit, setTool, setMeasure, flip, generate, addItem, deleteSel, duplicateSel,
    dimChange, setTotalArea, clearAll, setField, action, exportJson, exportSvg, exportPng, importJson,
    getSel: () => getSel() as SelObj | null,
    heatStats: () => (heatCache.v ? heatCache.v.stats : null),
    hasHostedContent: () => !!(doc.walls.length || doc.doors.length),
    getUi: () => ui,
    subscribeUi: (f: () => void) => { uiSubs.add(f); return () => { uiSubs.delete(f); }; },
    units: { isM, toDisp, fromDisp, fmt, fmtArea, areaDisp, areaFrom },
  };
}
