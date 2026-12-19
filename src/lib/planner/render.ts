// @ts-nocheck
/* Builds the SVG markup for the plan in world (meter) coordinates. */
import { Geo as G } from './geometry';
import { Walk } from './walkpath';

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n = (v) => +v.toFixed(4);

  /**
   * o: { s: px per meter, ui: bool (handles/hit areas), sel: {k,id}|null, fmt: len->string, preview: {a,b}|null }
   */
  function scene(doc, o) {
    o = o || {};
    const s = o.s || 1;
    const ui = !!o.ui;
    const sel = o.sel || null;
    const overlapping = new Set(o.overlapping || []);
    const multi = new Set((o.multi || []).map((m) => m.k + ':' + m.id));
    const fmt = o.fmt || ((v) => v.toFixed(2));
    const P = doc.perimeter;
    const fs = 12 / s; // 12px text
    const BIG = 100000;
    let h = '';

    const doors = doc.doors.map((d) => ({ d, g: G.doorGeom(doc, d) })).filter((x) => x.g);

    // Doors punch gaps in walls through a mask.
    h += `<mask id="wallmask" maskUnits="userSpaceOnUse" x="${-BIG}" y="${-BIG}" width="${2 * BIG}" height="${2 * BIG}">`;
    h += `<rect x="${-BIG}" y="${-BIG}" width="${2 * BIG}" height="${2 * BIG}" fill="#fff"/>`;
    for (const { d, g: dg } of doors) {
      h += `<rect transform="translate(${n(dg.c.x)} ${n(dg.c.y)}) rotate(${n(dg.angle)})" x="${n(-d.w / 2)}" y="-0.3" width="${n(d.w)}" height="0.6" fill="#000"/>`;
    }
    h += '</mask>';

    // Floor
    if (P.length >= 3) {
      h += `<polygon points="${P.map((p) => `${n(p.x)},${n(p.y)}`).join(' ')}" fill="#fbfaf6"/>`;
    }

    // Walkpath heat map (above the floor, below walls and furniture)
    if (o.heat) h += `<image href="${o.heat.href}" x="${n(o.heat.x)}" y="${n(o.heat.y)}" width="${n(o.heat.w)}" height="${n(o.heat.h)}" preserveAspectRatio="none" opacity=".62" pointer-events="none"/>`;

    // Walls (masked)
    h += '<g mask="url(#wallmask)" stroke-linecap="square">';
    if (P.length >= 3) {
      h += `<polygon points="${P.map((p) => `${n(p.x)},${n(p.y)}`).join(' ')}" fill="none" stroke="#0f6f8a" stroke-width="0.07" stroke-linejoin="miter"/>`;
    }
    for (const w of doc.walls) {
      const on = sel && sel.k === 'wall' && sel.id === w.id;
      h += `<line x1="${n(w.a.x)}" y1="${n(w.a.y)}" x2="${n(w.b.x)}" y2="${n(w.b.y)}" stroke="${on ? '#2b7de9' : '#3a3a3a'}" stroke-width="${w.t}"/>`;
    }
    h += '</g>';

    // Area label
    if (P.length >= 3 && o.fmtArea) {
      const c = G.centroid(P);
      h += `<text x="${n(c.x)}" y="${n(c.y)}" font-size="${n(fs * 1.4)}" text-anchor="middle" dominant-baseline="middle" fill="#0f6f8a" fill-opacity=".55" font-weight="600" font-family="system-ui,sans-serif" pointer-events="none">${esc(o.fmtArea(G.area(P)))}</text>`;
    }

    // Perimeter dimension labels
    if (P.length >= 3) {
      const sgn = G.signedArea(P) > 0 ? 1 : -1;
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length];
        const len = G.dist(a, b);
        if (len < 0.05) continue;
        const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
        const off = 0.45 + 6 / s;
        const mx = (a.x + b.x) / 2 + uy * sgn * off, my = (a.y + b.y) / 2 - ux * sgn * off;
        h += `<text x="${n(mx)}" y="${n(my)}" font-size="${n(fs)}" text-anchor="middle" dominant-baseline="middle" fill="#555" stroke="#fff" stroke-width="${n(3 / s)}" paint-order="stroke" font-family="system-ui,sans-serif">${esc(fmt(len))}</text>`;
      }
    }

    // Perimeter edge hit areas (lowest, so walls/doors/items win)
    if (ui) {
      P.forEach((a, i) => {
        const b = P[(i + 1) % P.length];
        const cur = Math.abs(a.y - b.y) < 1e-6 ? 'ns-resize' : Math.abs(a.x - b.x) < 1e-6 ? 'ew-resize' : 'move';
        h += `<line data-k="pedge" data-i="${i}" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="rgba(0,0,0,0)" stroke-width="${n(12 / s)}" pointer-events="stroke" style="cursor:${cur}"/>`;
      });
    }

    // Doors (leaf + swing arc)
    for (const { d, g: dg } of doors) {
      const on = sel && sel.k === 'door' && sel.id === d.id;
      const col = on ? '#2b7de9' : '#8a5a2b';
      h += `<g data-k="door" data-id="${d.id}" style="cursor:pointer">`;
      h += `<line x1="${n(dg.hinge.x)}" y1="${n(dg.hinge.y)}" x2="${n(dg.leafEnd.x)}" y2="${n(dg.leafEnd.y)}" stroke="${col}" stroke-width="0.06"/>`;
      h += `<path d="M ${n(dg.closed.x)} ${n(dg.closed.y)} A ${n(d.w)} ${n(d.w)} 0 0 ${dg.sweep} ${n(dg.leafEnd.x)} ${n(dg.leafEnd.y)}" fill="${on ? 'rgba(43,125,233,.10)' : 'rgba(138,90,43,.06)'}" stroke="${col}" stroke-width="0.025" stroke-dasharray="0.08 0.06"/>`;
      if (ui) {
        h += `<rect transform="translate(${n(dg.c.x)} ${n(dg.c.y)}) rotate(${n(dg.angle)})" x="${n(-d.w / 2)}" y="-0.25" width="${n(d.w)}" height="0.5" fill="rgba(0,0,0,0)" pointer-events="all"/>`;
      }
      h += '</g>';
    }

    // Wall hit areas
    if (ui) {
      for (const w of doc.walls) {
        h += `<line data-k="wall" data-id="${w.id}" x1="${n(w.a.x)}" y1="${n(w.a.y)}" x2="${n(w.b.x)}" y2="${n(w.b.y)}" stroke="rgba(0,0,0,0)" stroke-width="${n(Math.max(w.t, 10 / s))}" stroke-linecap="round" pointer-events="stroke" style="cursor:move"/>`;
      }
    }

    // Items
    // rugs are drawn first so every other piece of furniture sits on top of them
    const ordered = [...doc.items].sort((p, q) => (q.shape === 'rug' ? 1 : 0) - (p.shape === 'rug' ? 1 : 0));
    for (const it of ordered) {
      const on = (sel && sel.k === 'item' && sel.id === it.id) || multi.has('item:' + it.id);
      const over = overlapping.has(it.id); // overlaps another item: shown disabled, with a warning badge
      const col = over ? '#d9dcdd' : it.color;
      const stroke = on ? '#2b7de9' : over ? '#8f979c' : '#6b6b6b';
      const dash = over && !on ? ' stroke-dasharray="5 3"' : '';
      h += `<g data-k="item" data-id="${it.id}" transform="translate(${n(it.x)} ${n(it.y)}) rotate(${n(it.rot)})" style="cursor:move">`;
      if (it.shape === 'toilet') { // top view: cistern at the back, seat + bowl in front
        const x0 = -it.w / 2, y0 = -it.h / 2, y1 = it.h / 2;
        const th = it.h * 0.28, bh = it.h - th + it.h * 0.04, sw = on ? 2 : 1.2;
        const ec = y1 - bh / 2;
        h += `<ellipse cx="0" cy="${n(ec)}" rx="${n(it.w * 0.5)}" ry="${n(bh / 2)}" fill="${esc(col)}" fill-opacity="${over ? '.6' : '.92'}" stroke="${stroke}"${dash} stroke-width="${sw}" vector-effect="non-scaling-stroke"/>`;
        h += `<ellipse cx="0" cy="${n(ec + it.h * 0.02)}" rx="${n(it.w * 0.33)}" ry="${n(bh * 0.36)}" fill="#fff" fill-opacity=".75" stroke="${stroke}"${dash} stroke-width="1" vector-effect="non-scaling-stroke"/>`;
        h += `<rect x="${n(x0)}" y="${n(y0)}" width="${n(it.w)}" height="${n(th)}" rx="0.03" fill="${esc(col)}" fill-opacity="${over ? '.6' : '.92'}" stroke="${stroke}"${dash} stroke-width="${sw}" vector-effect="non-scaling-stroke"/>`;
      } else if (it.shape === 'zigzag') {
        const pn = 4, pts = [];
        for (let k = 0; k <= pn; k++) pts.push(`${n(-it.w / 2 + (it.w * k) / pn)},${n(k % 2 ? it.h / 2 : -it.h / 2)}`);
        h += `<rect x="${n(-it.w / 2)}" y="${n(-it.h / 2)}" width="${n(it.w)}" height="${n(it.h)}" fill="rgba(0,0,0,0)" pointer-events="all"/>`;
        h += `<polyline points="${pts.join(' ')}" fill="none" stroke="${on ? '#2b7de9' : esc(col)}" stroke-width="0.04" stroke-linejoin="miter" stroke-linecap="square"/>`;
      } else if (it.shape === 'L') {
        const { a, b, x0, y0, x1, y1 } = lGeom(it);
        const pts = [[x0, y0], [x0 + a, y0], [x0 + a, y1 - b], [x1, y1 - b], [x1, y1], [x0, y1]];
        h += `<polygon transform="scale(${it.mirror ? -1 : 1} 1)" points="${pts.map((q) => `${n(q[0])},${n(q[1])}`).join(' ')}" fill="${esc(col)}" fill-opacity="${over ? '.6' : '.92'}" stroke="${stroke}"${dash} stroke-width="${on ? 2 : 1.2}" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
      } else if (it.shape === 'rug') {
        h += `<rect x="${n(-it.w / 2)}" y="${n(-it.h / 2)}" width="${n(it.w)}" height="${n(it.h)}" rx="0.04" fill="${esc(col)}" fill-opacity="${over ? '.6' : '.85'}" stroke="${stroke}"${dash} stroke-width="${on ? 2 : 1.2}" vector-effect="non-scaling-stroke"/>`;
        const m = Math.min(0.12, Math.min(it.w, it.h) / 6);
        h += `<rect x="${n(-it.w / 2 + m)}" y="${n(-it.h / 2 + m)}" width="${n(Math.max(0.01, it.w - 2 * m))}" height="${n(Math.max(0.01, it.h - 2 * m))}" rx="0.02" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.2" stroke-dasharray="5 3" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
      } else if (it.shape === 'circle') {
        h += `<ellipse rx="${n(it.w / 2)}" ry="${n(it.h / 2)}" fill="${esc(col)}" fill-opacity="${over ? '.6' : '.92'}" stroke="${stroke}"${dash} stroke-width="${on ? 2 : 1.2}" vector-effect="non-scaling-stroke"/>`;
      } else {
        const rx = it.shape === 'pill' ? Math.min(it.w, it.h) / 2 : 0.03;
        h += `<rect x="${n(-it.w / 2)}" y="${n(-it.h / 2)}" width="${n(it.w)}" height="${n(it.h)}" rx="${n(rx)}" fill="${esc(col)}" fill-opacity="${over ? '.6' : '.92'}" stroke="${stroke}"${dash} stroke-width="${on ? 2 : 1.2}" vector-effect="non-scaling-stroke"/>`;
      }
      if (Math.min(it.w, it.h) * s < 12 && it.shape !== 'zigzag') h += `<rect x="${n(-it.w / 2)}" y="${n(-Math.max(it.h, 12 / s) / 2)}" width="${n(it.w)}" height="${n(Math.max(it.h, 12 / s))}" fill="rgba(0,0,0,0)" pointer-events="all"/>`;
      if (it.label) {
        h += `<text transform="rotate(${n(-it.rot)})" font-size="${n(Math.min(fs, Math.max(it.w, it.h) / 4))}" text-anchor="middle" dominant-baseline="middle" fill="${over ? '#7b8388' : '#333'}" font-family="system-ui,sans-serif" pointer-events="none">${esc(it.label)}</text>`;
      }
      h += '</g>';
      if (over && ui) { // "!" badge at the top-right corner of the item's footprint, constant size on screen
        const pts = Walk.itemParts(it).flat();
        const bx = Math.max(...pts.map((q) => q.x)), by = Math.min(...pts.map((q) => q.y)), r = 8 / s;
        h += `<g pointer-events="none"><circle cx="${n(bx)}" cy="${n(by)}" r="${n(r)}" fill="#b23a2e" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`
          + `<text x="${n(bx)}" y="${n(by)}" font-size="${n(12 / s)}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="#fff" font-family="system-ui,sans-serif">!</text></g>`;
      }
    }

    // Rulers (measurements)
    for (const r of doc.rulers || []) {
      const on = (sel && sel.k === 'ruler' && sel.id === r.id) || multi.has('ruler:' + r.id);
      h += rulerSvg(r.a, r.b, on ? '#2b7de9' : '#d6336c', fs, s, fmt);
      if (ui) h += `<line data-k="ruler" data-id="${r.id}" x1="${n(r.a.x)}" y1="${n(r.a.y)}" x2="${n(r.b.x)}" y2="${n(r.b.y)}" stroke="rgba(0,0,0,0)" stroke-width="${n(12 / s)}" pointer-events="stroke" style="cursor:move"/>`;
    }

    if (ui && o.marquee) {
      const m = o.marquee;
      h += `<rect x="${n(Math.min(m.a.x, m.b.x))}" y="${n(Math.min(m.a.y, m.b.y))}" width="${n(Math.abs(m.a.x - m.b.x))}" height="${n(Math.abs(m.a.y - m.b.y))}" fill="rgba(43,125,233,.10)" stroke="#2b7de9" stroke-width="1.2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
    }

    if (ui) {
      if (o.rpreview) h += rulerSvg(o.rpreview.a, o.rpreview.b, '#d6336c', fs, s, fmt, true);
      // Wall preview
      if (o.preview) h += `<line x1="${n(o.preview.a.x)}" y1="${n(o.preview.a.y)}" x2="${n(o.preview.b.x)}" y2="${n(o.preview.b.y)}" stroke="#2b7de9" stroke-width="0.1" stroke-dasharray="0.2 0.12"/>` + lenLabel(o.preview.a, o.preview.b, fs, s, fmt);
      // "+" handles at edge midpoints: drag to pull out a new corner
      P.forEach((a, i) => {
        const b = P[(i + 1) % P.length];
        if (G.dist(a, b) * s < 36) return;
        h += `<circle data-k="pmid" data-i="${i}" cx="${n((a.x + b.x) / 2)}" cy="${n((a.y + b.y) / 2)}" r="${n(4.5 / s)}" fill="#fff" stroke="#c0392b" stroke-width="1.2" stroke-dasharray="2 2" vector-effect="non-scaling-stroke" style="cursor:copy"/>`;
      });
      // Perimeter vertex handles
      P.forEach((p, i) => {
        h += `<circle data-k="vertex" data-i="${i}" cx="${n(p.x)}" cy="${n(p.y)}" r="${n(6 / s)}" fill="#fff" stroke="#c0392b" stroke-width="1.5" vector-effect="non-scaling-stroke" style="cursor:move"/>`;
      });
      // Selected item handles
      if (sel && sel.k === 'item') {
        const it = doc.items.find((x) => x.id === sel.id);
        if (it) {
          const r = 6 / s;
          h += `<g transform="translate(${n(it.x)} ${n(it.y)}) rotate(${n(it.rot)})">`;
          if (it.shape === 'box') { // one handle per side
            const x0 = -it.w / 2, y0 = -it.h / 2, x1 = it.w / 2, y1 = it.h / 2;
            [[0, y0, 'ns-resize', 0], [x1, 0, 'ew-resize', 3], [0, y1, 'ns-resize', 4], [x0, 0, 'ew-resize', 5]].forEach(([hx, hy, cur, e]) => {
              h += `<rect data-k="handle" data-h="ledge" data-e="${e}" x="${n(hx - r)}" y="${n(hy - r)}" width="${n(2 * r)}" height="${n(2 * r)}" fill="#fff" stroke="#2b7de9" stroke-width="1.5" vector-effect="non-scaling-stroke" style="cursor:${cur}"/>`;
            });
          }
          if (it.shape === 'L') { // one handle per side, drawn in the mirrored frame
            const { a, b, x0, y0, x1, y1 } = lGeom(it);
            const hs = [[x0 + a / 2, y0, 'ns-resize'], [x0 + a, (y0 + y1 - b) / 2, 'ew-resize'], [(x0 + a + x1) / 2, y1 - b, 'ns-resize'],
              [x1, y1 - b / 2, 'ew-resize'], [0, y1, 'ns-resize'], [x0, 0, 'ew-resize']];
            h += `<g transform="scale(${it.mirror ? -1 : 1} 1)">`;
            hs.forEach(([hx, hy, cur], e) => {
              h += `<rect data-k="handle" data-h="ledge" data-e="${e}" x="${n(hx - r)}" y="${n(hy - r)}" width="${n(2 * r)}" height="${n(2 * r)}" fill="#fff" stroke="#2b7de9" stroke-width="1.5" vector-effect="non-scaling-stroke" style="cursor:${cur}"/>`;
            });
            h += '</g>';
          }
          h += `<line x1="0" y1="${n(-it.h / 2)}" x2="0" y2="${n(-it.h / 2 - 22 / s)}" stroke="#2b7de9" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
          h += `<circle data-k="handle" data-h="rotate" cx="0" cy="${n(-it.h / 2 - 22 / s)}" r="${n(r)}" fill="#fff" stroke="#2b7de9" stroke-width="1.5" vector-effect="non-scaling-stroke" style="cursor:grab"/>`;
          if (it.shape !== 'L' && it.shape !== 'box') h += `<rect data-k="handle" data-h="resize" x="${n(it.w / 2 - r)}" y="${n(it.h / 2 - r)}" width="${n(2 * r)}" height="${n(2 * r)}" fill="#fff" stroke="#2b7de9" stroke-width="1.5" vector-effect="non-scaling-stroke" style="cursor:nwse-resize"/>`;
          h += '</g>';
        }
      }
      // Selected ruler: endpoints
      if (sel && sel.k === 'ruler') {
        const r = (doc.rulers || []).find((x) => x.id === sel.id);
        if (r) for (const end of ['a', 'b']) {
          h += `<circle data-k="rulerend" data-id="${r.id}" data-end="${end}" cx="${n(r[end].x)}" cy="${n(r[end].y)}" r="${n(6 / s)}" fill="#fff" stroke="#2b7de9" stroke-width="1.5" vector-effect="non-scaling-stroke" style="cursor:crosshair"/>`;
        }
      }
      // Selected wall: endpoints + length
      if (sel && sel.k === 'wall') {
        const w = doc.walls.find((x) => x.id === sel.id);
        if (w) {
          for (const end of ['a', 'b']) {
            h += `<circle data-k="wallend" data-id="${w.id}" data-end="${end}" cx="${n(w[end].x)}" cy="${n(w[end].y)}" r="${n(6 / s)}" fill="#fff" stroke="#2b7de9" stroke-width="1.5" vector-effect="non-scaling-stroke" style="cursor:crosshair"/>`;
          }
          if (G.dist(w.a, w.b) * s >= 36) h += `<circle data-k="wmid" data-id="${w.id}" cx="${n((w.a.x + w.b.x) / 2)}" cy="${n((w.a.y + w.b.y) / 2)}" r="${n(4.5 / s)}" fill="#fff" stroke="#2b7de9" stroke-width="1.2" stroke-dasharray="2 2" vector-effect="non-scaling-stroke" style="cursor:copy"/>`;
          h += lenLabel(w.a, w.b, fs, s, fmt);
        }
      }
    }
    return h;
  }

  function rulerSvg(a, b, col, fs, s, fmt, dashed) {
    const len = G.dist(a, b);
    if (len < 1e-6) return '';
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    const tk = 7 / s;
    let ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    ang += 90; // text runs perpendicular to the line, kept as upright as possible
    while (ang > 90) ang -= 180;
    while (ang <= -90) ang += 180;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    let h = `<g pointer-events="none">`;
    h += `<line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke="${col}" stroke-width="1.5" vector-effect="non-scaling-stroke"${dashed ? ' stroke-dasharray="6 4"' : ''}/>`;
    for (const p of [a, b]) {
      h += `<line x1="${n(p.x - uy * tk)}" y1="${n(p.y + ux * tk)}" x2="${n(p.x + uy * tk)}" y2="${n(p.y - ux * tk)}" stroke="${col}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
    }
    h += `<text transform="translate(${n(mx)} ${n(my)}) rotate(${n(ang)})" y="0" font-size="${n(fs)}" text-anchor="middle" dominant-baseline="central" fill="${col}" font-weight="600" stroke="#fff" stroke-width="${n(5 / s)}" paint-order="stroke" font-family="system-ui,sans-serif">${esc(fmt(len))}</text>`;
    return h + '</g>';
  }

  function lGeom(it) {
    const a = Math.max(0.05, Math.min(it.arm || 0.5, it.w - 0.05));
    const b = Math.max(0.05, Math.min(it.arm2 || it.arm || 0.5, it.h - 0.05));
    return { a, b, x0: -it.w / 2, y0: -it.h / 2, x1: it.w / 2, y1: it.h / 2 };
  }

  function lenLabel(a, b, fs, s, fmt) {
    const len = G.dist(a, b);
    return `<text x="${n((a.x + b.x) / 2)}" y="${n((a.y + b.y) / 2 - 10 / s)}" font-size="${n(fs)}" text-anchor="middle" fill="#2b7de9" stroke="#fff" stroke-width="${n(3 / s)}" paint-order="stroke" font-family="system-ui,sans-serif" pointer-events="none">${esc(fmt(len))}</text>`;
  }

export const Render = { scene };
