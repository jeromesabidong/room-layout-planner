/* Pure geometry helpers. All units are meters. Works in browser (window.Geo) and node (module.exports). */
(function (root) {
  const G = {};

  G.dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  G.signedArea = (p) => {
    let a = 0;
    for (let i = 0; i < p.length; i++) {
      const q = p[(i + 1) % p.length];
      a += p[i].x * q.y - q.x * p[i].y;
    }
    return a / 2;
  };
  G.area = (p) => Math.abs(G.signedArea(p));
  G.centroid = (p) => {
    const A = G.signedArea(p);
    if (Math.abs(A) < 1e-9) return p[0] || { x: 0, y: 0 };
    let cx = 0, cy = 0;
    for (let i = 0; i < p.length; i++) {
      const q = p[(i + 1) % p.length], c = p[i].x * q.y - q.x * p[i].y;
      cx += (p[i].x + q.x) * c; cy += (p[i].y + q.y) * c;
    }
    return { x: cx / (6 * A), y: cy / (6 * A) };
  };

  G.bbox = (pts) => {
    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    for (const p of pts) {
      minx = Math.min(minx, p.x); miny = Math.min(miny, p.y);
      maxx = Math.max(maxx, p.x); maxy = Math.max(maxy, p.y);
    }
    if (!pts.length) return { minx: 0, miny: 0, maxx: 0, maxy: 0, w: 0, h: 0 };
    return { minx, miny, maxx, maxy, w: maxx - minx, h: maxy - miny };
  };

  // Unit-ish shape templates in a w x d box (top-left origin, y down).
  G.preset = (kind, w, d) => {
    let pts;
    if (kind === 'L') {
      const nx = w * 0.4, ny = d * 0.45;
      pts = [[0, 0], [w - nx, 0], [w - nx, ny], [w, ny], [w, d], [0, d]];
    } else if (kind === 'U') {
      const a = w / 3, c = d * 0.55;
      pts = [[0, 0], [a, 0], [a, c], [2 * a, c], [2 * a, 0], [w, 0], [w, d], [0, d]];
    } else if (kind === 'T') {
      const a = w / 3, c = d * 0.4;
      pts = [[0, 0], [w, 0], [w, c], [2 * a, c], [2 * a, d], [a, d], [a, c], [0, c]];
    } else {
      pts = [[0, 0], [w, 0], [w, d], [0, d]];
    }
    return pts.map(([x, y]) => ({ x, y }));
  };

  // Build a perimeter of the given kind whose area equals `area` (m^2) and whose bbox has width/depth = ratio.
  G.generate = (kind, area, ratio) => {
    const base = G.preset(kind, ratio, 1);
    const k = Math.sqrt(area / G.area(base));
    return base.map((p) => ({ x: p.x * k, y: p.y * k }));
  };

  // Mirror points about the bbox of `ref` (axis 'h' = left/right mirror, 'v' = top/bottom mirror).
  G.flipPoint = (p, axis, bb) =>
    axis === 'h' ? { x: bb.minx + bb.maxx - p.x, y: p.y } : { x: p.x, y: bb.miny + bb.maxy - p.y };

  G.nearestOnSeg = (p, a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    const pt = { x: a.x + dx * t, y: a.y + dy * t };
    return { t, pt, dist: G.dist(p, pt) };
  };

  // Host segment of a door: {k:'p', i} perimeter edge or {k:'w', id} interior wall.
  G.hostSeg = (doc, host) => {
    if (host.k === 'p') {
      const P = doc.perimeter;
      if (P.length < 2) return null;
      return { a: P[host.i % P.length], b: P[(host.i + 1) % P.length], thick: 0.07 };
    }
    const w = doc.walls.find((x) => x.id === host.id);
    return w ? { a: w.a, b: w.b, thick: w.t } : null;
  };

  // Clamp t so the door opening stays on its wall.
  G.clampDoorT = (t, width, len) => {
    if (len <= width) return 0.5;
    const m = width / 2 / len;
    return Math.max(m, Math.min(1 - m, t));
  };

  G.doorGeom = (doc, d) => {
    const seg = G.hostSeg(doc, d.host);
    if (!seg) return null;
    const len = G.dist(seg.a, seg.b);
    if (len < 1e-6) return null;
    const u = { x: (seg.b.x - seg.a.x) / len, y: (seg.b.y - seg.a.y) / len };
    const n = { x: -u.y, y: u.x };
    const c = { x: seg.a.x + u.x * len * d.t, y: seg.a.y + u.y * len * d.t };
    const h = d.w / 2;
    const jambA = { x: c.x - u.x * h, y: c.y - u.y * h };
    const jambB = { x: c.x + u.x * h, y: c.y + u.y * h };
    const hinge = d.hinge ? jambB : jambA;
    const closed = d.hinge ? jambA : jambB;
    const leafDir = { x: n.x * d.swing, y: n.y * d.swing };
    const leafEnd = { x: hinge.x + leafDir.x * d.w, y: hinge.y + leafDir.y * d.w };
    const cd = { x: (closed.x - hinge.x) / d.w, y: (closed.y - hinge.y) / d.w };
    const cross = cd.x * leafDir.y - cd.y * leafDir.x;
    return {
      seg, len, u, n, c, hinge, closed, leafEnd,
      sweep: cross > 0 ? 1 : 0,
      angle: (Math.atan2(u.y, u.x) * 180) / Math.PI,
      thick: seg.thick,
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = G;
  else root.Geo = G;
})(typeof window !== 'undefined' ? window : this);
