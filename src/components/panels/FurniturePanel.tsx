"use client";
import { useMemo } from "react";
import { CATALOG, type CatalogEntry } from "@/lib/planner/catalog";
import { Render } from "@/lib/planner/render";
import { State } from "@/lib/planner/state";
import { usePlanner, useDocVersion, useUi } from "../PlannerContext";
import { PanelTitle } from "../ui";

function previewSvg(c: CatalogEntry) {
  const maxW = 110, maxH = 46;
  const tall = c.h > c.w; // draw the long side horizontally
  const pw = tall ? c.h : c.w, ph = tall ? c.w : c.h;
  const sc = Math.min(maxW / pw, maxH / ph, 60);
  const pad = 4 / sc;
  const it = { id: "pv", label: "", shape: c.shape || "rect", x: 0, y: 0, w: c.w, h: c.h, rot: tall ? 90 : 0, color: c.color, arm: c.arm, arm2: c.arm2 || c.arm, mirror: false };
  const inner: string = Render.scene({ perimeter: [], walls: [], doors: [], items: [it] }, { s: sc, ui: false });
  const w = pw + 2 * pad, h = ph + 2 * pad;
  // scene() emits a <mask> with a fixed id; harmless here, so strip it to avoid duplicate ids
  const body = inner.replace(/<mask[\s\S]*?<\/mask>/, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-w / 2} ${-h / 2} ${w} ${h}" width="${Math.round(w * sc)}" height="${Math.round(h * sc)}" style="display:block;max-width:100%;max-height:100%">${body}</svg>`;
}

export function FurniturePanel() {
  const { editor } = usePlanner();
  return editor ? <Body /> : null;
}

function Body() {
  const ed = usePlanner().editor!;
  const ui = useUi(ed);
  useDocVersion();
  const previews = useMemo(() => CATALOG.map(previewSvg), []);
  const u = ed.units;
  const n = (v: number) => +u.toDisp(v).toFixed(2);
  return (
    <div>
      <PanelTitle>Add furniture</PanelTitle>
      <div className={`grid grid-cols-2 gap-1.5 ${ui.measure ? "pointer-events-none opacity-45" : ""}`} inert={ui.measure}>
        {CATALOG.map((c, i) => (
          <button key={c.name} type="button" onClick={() => ed.addItem(c)}
            className="flex cursor-pointer flex-col items-start rounded border border-line bg-white p-1.5 text-left hover:border-edge hover:bg-hover">
            <span className="mb-[5px] flex h-[54px] w-full items-center justify-center rounded border border-line bg-bg" dangerouslySetInnerHTML={{ __html: previews[i] }} />
            {c.name}
            <small className="text-muted">{n(c.w)} × {n(c.h)} {State.prefs.units}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
