// @ts-nocheck
/* Walkpath heat map: how much clear width does a walker have at each point of the floor?
 *
 * Model: clear width at a point = 2 x (distance to the nearest obstacle). A person walking
 * through that point needs roughly their body width, plus comfort margin, on both sides.
 * Obstacles: perimeter walls, interior walls (door openings are gaps), and furniture footprints.
 *
 * Thresholds (clear width W, metres) - see BANDS. Basis:
 *   body: shoulder breadth ~0.41 (F) - 0.45 (M) m for Korean adults (+~0.05 m clothing)
 *   0.45  below this a person cannot pass
 *   0.60  sideways shuffle / very tight
 *   0.75  min. clear gap between furniture where movement is essential (UK Lifetime Homes 750 mm)
 *   0.90  comfortable single-person corridor (UN Enable low-traffic corridor >= 0.90 m)
 *   1.20  turn around / pass another person / wheelchair 180° turn
 * Works in the browser (window.Walk) and in node (module.exports). */
import { Geo as G } from './geometry';
const W: any = {};

  // colour stops: [clear width, [r,g,b]]
  W.STOPS = [
    [0.45, [214, 40, 40]],
    [0.6, [240, 100, 30]],
    [0.75, [250, 190, 60]],
    [0.9, [200, 225, 80]],
    [1.2, [50, 185, 100]],
  ];
  W.BLOCKED = [128, 128, 128]; // grey = no-go
  W.BLOCK_LIMIT = 0.45;
  W.MIDS = [null, 0.525, 0.675, 0.825, 1.05, 1.3]; // representative width per band, for legend swatches
  W.BANDS = [
    { label: 'No-go', max: 0.45 },
    { label: 'Very tight', max: 0.6 },
    { label: 'Tight', max: 0.75 },
    { label: 'Passable', max: 0.9 },
    { label: 'Comfortable', max: 1.2 },
    { label: 'Spacious', max: Infinity },
  ];

  W.color = (cw) => {
    const S = W.STOPS;
    if (cw < S[0][0]) return W.BLOCKED;
    if (cw >= S[S.length - 1][0]) return S[S.length - 1][1];
    for (let i = 1; i < S.length; i++) {
      if (cw < S[i][0]) {
        const t = (cw - S[i - 1][0]) / (S[i][0] - S[i - 1][0]);
        return S[i - 1][1].map((v, k) => Math.round(v + (S[i][1][k] - v) * t));
      }
    }
    return S[S.length - 1][1];
  };

  const ellipse = (rx, ry, n = 24) => Array.from({ length: n }, (_, i) => [rx * Math.cos((2 * Math.PI * i) / n), ry * Math.sin((2 * Math.PI * i) / n)]);

  // Footprint of an item in local coordinates. closed:false => polyline with thickness.
  function localShape(it) {
    const x0 = -it.w / 2, y0 = -it.h / 2, x1 = it.w / 2, y1 = it.h / 2;
    if (it.shape === 'circle') return { pts: ellipse(it.w / 2, it.h / 2), closed: true };
    if (it.shape === 'pill') {
      const horiz = it.w >= it.h, long = Math.max(it.w, it.h), r = Math.min(it.w, it.h) / 2, cl = long / 2 - r, k = 8, pts = [];
      for (let i = 0; i <= k; i++) { const a = -Math.PI / 2 + (Math.PI * i) / k; pts.push([cl + r * Math.cos(a), r * Math.sin(a)]); }
      for (let i = 0; i <= k; i++) { const a = Math.PI / 2 + (Math.PI * i) / k; pts.push([-cl + r * Math.cos(a), r * Math.sin(a)]); }
      return { pts: horiz ? pts : pts.map(([x, y]) => [y, x]), closed: true };
    }
    if (it.shape === 'L') {
      const a = Math.max(0.05, Math.min(it.arm || 0.5, it.w - 0.05));
      const b = Math.max(0.05, Math.min(it.arm2 || it.arm || 0.5, it.h - 0.05));
      let pts = [[x0, y0], [x0 + a, y0], [x0 + a, y1 - b], [x1, y1 - b], [x1, y1], [x0, y1]];
      if (it.mirror) pts = pts.map(([x, y]) => [-x, y]);
      return { pts, closed: true };
    }
    if (it.shape === 'zigzag') {
      const pts = [];
      for (let k = 0; k <= 4; k++) pts.push([x0 + (it.w * k) / 4, k % 2 ? y1 : y0]);
      return { pts, closed: false, half: 0.02 };
    }
    return { pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], closed: true };
  }

  function worldPts(it) {
    const sh = localShape(it);
    const c = Math.cos((it.rot * Math.PI) / 180), s = Math.sin((it.rot * Math.PI) / 180);
    return { closed: sh.closed, half: sh.half || 0, pts: sh.pts.map(([x, y]) => ({ x: it.x + x * c - y * s, y: it.y + x * s + y * c })) };
  }

  const inPoly = (x, y, P) => {
    let inside = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[i], b = P[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  };

  // Split a host segment around the doors on it, returning solid sub-segments.
  function splitByDoors(a, b, doors) {
    const L = G.dist(a, b);
    if (L < 1e-9) return [];
    const gaps = doors.map((d) => [d.t * L - d.w / 2, d.t * L + d.w / 2]).sort((p, q) => p[0] - q[0]);
    const out = [];
    let cur = 0;
    for (const [g0, g1] of gaps) {
      if (g0 > cur + 1e-6) out.push([cur, Math.min(g0, L)]);
      cur = Math.max(cur, g1);
    }
    if (cur < L - 1e-6) out.push([cur, L]);
    const at = (d) => ({ x: a.x + ((b.x - a.x) * d) / L, y: a.y + ((b.y - a.y) * d) / L });
    return out.map(([d0, d1]) => [at(d0), at(d1)]);
  }

  // Share of open floor per band. `k` scales the thresholds (k > 1 = stricter).
  W.stats = (res, k) => {
    const counts = W.BANDS.map(() => 0);
    let free = 0;
    for (let i = 0; i < res.cw.length; i++) {
      const v = res.cw[i];
      if (v < 0) continue;
      free++;
      counts[W.BANDS.findIndex((b) => v / k < b.max)]++;
    }
    return counts.map((c) => (free ? c / free : 0));
  };

  /** Returns {x,y,w,h,cols,rows,cell,cw:Float32Array (clear width, -1 outside), stats} or null. */
  W.compute = (doc, opts) => {
    const P = doc.perimeter;
    if (!P || P.length < 3) return null;
    const bb = G.bbox(P);
    let cell = (opts && opts.cell) || 0.05;
    while (Math.ceil(bb.w / cell) * Math.ceil(bb.h / cell) > 70000) cell *= 1.25;
    const cols = Math.max(1, Math.ceil(bb.w / cell)), rows = Math.max(1, Math.ceil(bb.h / cell));

    // obstacles as flat segments [ax, ay, bx, by, halfThickness]
    const segs = [];
    const pushSeg = (a, b, half) => segs.push(a.x, a.y, b.x, b.y, half);
    const doorsOn = (pred) => doc.doors.filter((d) => pred(d.host));
    P.forEach((a, i) => {
      const b = P[(i + 1) % P.length];
      for (const [p, q] of splitByDoors(a, b, doorsOn((h) => h.k === 'p' && h.i === i))) pushSeg(p, q, 0.035);
    });
    for (const w of doc.walls) {
      for (const [p, q] of splitByDoors(w.a, w.b, doorsOn((h) => h.k === 'w' && h.id === w.id))) pushSeg(p, q, w.t / 2);
    }
    const polys = [];
    for (const it of doc.items) {
      if (it.shape === 'rug') continue; // flat: you can walk over it
      const wp = worldPts(it);
      if (wp.closed) {
        polys.push(wp.pts);
        wp.pts.forEach((a, i) => pushSeg(a, wp.pts[(i + 1) % wp.pts.length], 0));
      } else {
        for (let i = 0; i + 1 < wp.pts.length; i++) pushSeg(wp.pts[i], wp.pts[i + 1], wp.half);
      }
    }

    const cw = new Float32Array(cols * rows);
    const n = segs.length;
    for (let r = 0; r < rows; r++) {
      const y = bb.miny + (r + 0.5) * cell;
      for (let c = 0; c < cols; c++) {
        const x = bb.minx + (c + 0.5) * cell;
        if (!inPoly(x, y, P)) { cw[r * cols + c] = -1; continue; }
        let blocked = false;
        for (const poly of polys) if (inPoly(x, y, poly)) { blocked = true; break; }
        if (blocked) { cw[r * cols + c] = -2; continue; } // under furniture
        let best = Infinity;
        for (let k = 0; k < n; k += 5) {
          const ax = segs[k], ay = segs[k + 1], dx = segs[k + 2] - ax, dy = segs[k + 3] - ay;
          const l2 = dx * dx + dy * dy;
          let t = l2 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const d = Math.hypot(x - ax - dx * t, y - ay - dy * t) - segs[k + 4];
          if (d < best) best = d;
        }
        cw[r * cols + c] = Math.max(0, 2 * best);
      }
    }

    return { x: bb.minx, y: bb.miny, w: cols * cell, h: rows * cell, cols, rows, cell, cw };
  };

  W.itemPolygon = (it) => worldPts(it).pts;

  // Footprint as convex pieces in world space (for collision tests): an L becomes two rectangles,
  // an open polyline (zig-zag) becomes one thin rectangle per segment.
  W.itemParts = (it) => {
    const wp = worldPts(it);
    const P = wp.pts;
    if (!wp.closed) {
      const out = [];
      for (let i = 0; i + 1 < P.length; i++) {
        const a = P[i], b = P[i + 1];
        const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const nx = (-(b.y - a.y) / L) * wp.half, ny = ((b.x - a.x) / L) * wp.half;
        out.push([{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny }]);
      }
      return out;
    }
    if (it.shape === 'L') {
      const [p0, p1, p2, p3, p4, p5] = P;
      // vertical arm p0-p1-q1-p5; horizontal bar q2-p3-p4-p5 (q2 = left end of the bar's top edge)
      const q1 = { x: p1.x + (p5.x - p0.x), y: p1.y + (p5.y - p0.y) };
      const q2 = { x: p0.x + (p2.x - p1.x), y: p0.y + (p2.y - p1.y) };
      return [[p0, p1, q1, p5], [q2, p3, p4, p5]];
    }
    return [P];
  }; // world-space footprint (for snapping)

export const Walk = W;
