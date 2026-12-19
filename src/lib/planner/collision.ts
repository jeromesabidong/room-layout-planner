/* Furniture-vs-furniture overlap detection (SAT on convex pieces).
 * Touching is not an overlap (items may sit flush); only real penetration counts. */
import { Walk } from './walkpath';
import type { Item, Pt } from './types';

const EPS = 1e-4;
type Poly = Pt[];
const parts = (it: Item): Poly[] => Walk.itemParts(it);

function mtvPolys(A: Poly, B: Poly): Pt | null {
  let best: Pt | null = null, bestO = Infinity;
  const cen = (P: Poly) => ({ x: P.reduce((s, p) => s + p.x, 0) / P.length, y: P.reduce((s, p) => s + p.y, 0) / P.length });
  for (const P of [A, B]) {
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      let nx = -(b.y - a.y), ny = b.x - a.x;
      const l = Math.hypot(nx, ny);
      if (l < 1e-12) continue;
      nx /= l; ny /= l;
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const p of A) { const d = p.x * nx + p.y * ny; if (d < minA) minA = d; if (d > maxA) maxA = d; }
      for (const p of B) { const d = p.x * nx + p.y * ny; if (d < minB) minB = d; if (d > maxB) maxB = d; }
      const o = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (o <= EPS) return null; // separating axis found
      if (o < bestO) { bestO = o; best = { x: nx, y: ny }; }
    }
  }
  if (!best) return null;
  const ca = cen(A), cb = cen(B);
  if ((ca.x - cb.x) * best.x + (ca.y - cb.y) * best.y < 0) best = { x: -best.x, y: -best.y };
  return { x: best.x * bestO, y: best.y * bestO };
}

/** Smallest translation that moves `a` out of `b`, or null if they don't overlap. */
export function mtv(a: Item, b: Item): Pt | null {
  if (a.shape === 'rug' || b.shape === 'rug') return null; // rugs go under furniture on purpose
  const dx = a.x - b.x, dy = a.y - b.y, ra = Math.hypot(a.w, a.h), rb = Math.hypot(b.w, b.h);
  if (Math.hypot(dx, dy) > (ra + rb) / 2 + 0.1) return null; // far apart
  let best: Pt | null = null;
  for (const pa of parts(a)) for (const pb of parts(b)) {
    const m = mtvPolys(pa, pb);
    if (m && (!best || Math.hypot(m.x, m.y) < Math.hypot(best.x, best.y))) best = m;
  }
  return best;
}

export const overlapIds = (it: Item, items: Item[]): Set<string> =>
  new Set(items.filter((o) => o.id !== it.id && mtv(it, o)).map((o) => o.id));

export const overlaps = (it: Item, items: Item[]) => overlapIds(it, items).size > 0;

/** Find the nearest free spot around the item's current position (spiral search). */
export function placeFree(it: Item, items: Item[]) {
  if (!overlaps(it, items)) return;
  const x0 = it.x, y0 = it.y;
  for (let r = 0.1; r <= 12; r += 0.1) {
    const n = Math.max(8, Math.round(r * 24));
    for (let k = 0; k < n; k++) {
      it.x = x0 + r * Math.cos((2 * Math.PI * k) / n);
      it.y = y0 + r * Math.sin((2 * Math.PI * k) / n);
      if (!overlaps(it, items)) return;
    }
  }
  it.x = x0; it.y = y0;
}
