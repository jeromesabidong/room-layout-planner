"use client";
import { Walk } from "@/lib/planner/walkpath";
import { State } from "@/lib/planner/state";
import { HEAT_ALPHA, NOGO_ALPHA, FLOOR } from "@/lib/planner/editor";
import { usePlanner, useDocVersion } from "../PlannerContext";
import { Check, Hint, PanelTitle } from "../ui";

// Legend swatches are blended over the floor exactly as the map is, so the colours match.
const blend = (c: number[], a: number) => `rgb(${c.map((v, i) => Math.round(v * a + FLOOR[i] * (1 - a)))})`;

export function WalkPanel() {
  const { editor } = usePlanner();
  return editor ? <Body /> : null;
}

function Body() {
  const ed = usePlanner().editor!;
  useDocVersion();
  const { prefs } = State;
  const u = ed.units;
  const k = 1 / (prefs.walkTol || 1);
  const tol = prefs.walkTol || 1;
  const stats: number[] | null = ed.heatStats();
  const edge = (i: number) => u.fmt(Walk.BANDS[i].max * k).replace(/ (m|ft)$/, "");
  const unit = u.isM() ? "m" : "ft";
  const nb = Walk.BANDS.length;
  const sub = Walk.BANDS.map((_: unknown, i: number) => (i === 0 ? `< ${edge(0)} ${unit}` : i === nb - 1 ? `≥ ${edge(i - 1)} ${unit}` : `${edge(i - 1)} – ${edge(i)} ${unit}`));
  const sw = Walk.BANDS.map((_: unknown, i: number) => (i === 0 ? blend(Walk.BLOCKED, HEAT_ALPHA * NOGO_ALPHA) : blend(Walk.color(Walk.MIDS[i]), HEAT_ALPHA)));
  const lo = Walk.STOPS[0][0], hi = Walk.STOPS[Walk.STOPS.length - 1][0];
  const grad = Walk.STOPS.map(([w, c]: [number, number[]]) => `${blend(c, HEAT_ALPHA)} ${Math.round(((w - lo) / (hi - lo)) * 100)}%`).join(", ");

  return (
    <div>
      <PanelTitle>Walkpaths</PanelTitle>
      <Check checked={!!prefs.walk} onChange={(v) => { prefs.walk = v; State.notify(); }}>Show walkpath heat map</Check>
      {prefs.walk && (
        <>
          <div className="mt-3">
            <label className="flex flex-col gap-0.5 text-xs text-muted">
              <span>Tolerance {tol === 1 ? "(default)" : tol < 1 ? `(stricter ×${(1 / tol).toFixed(2)})` : `(more lenient ×${tol.toFixed(2)})`}</span>
              <input type="range" min={0.6} max={1.4} step={0.05} value={tol} className="w-full" onChange={(e) => { prefs.walkTol = parseFloat(e.target.value); State.notify(); }} />
            </label>
            <div className="flex justify-between text-[11px] text-muted"><span>Strict</span><span>Lenient</span></div>
          </div>
          <div className="mt-2">
            <div className="mb-0.5 mt-1.5 h-2.5 rounded-[3px] border border-black/15" style={{ background: `linear-gradient(90deg, ${grad})` }} />
            {Walk.BANDS.map((b: { label: string }, i: number) => (
              <div key={i} className="my-[3px] flex items-center gap-2 text-xs">
                <span className="h-3 w-[18px] flex-none rounded-sm border border-black/15" style={{ background: sw[i] }} />
                <span className="flex-1">{i === 0 ? "No-go" : b.label} <small className="text-muted">{sub[i]}</small></span>
                <small className="text-muted">{stats ? Math.round(stats[i] * 100) + "%" : ""}</small>
              </div>
            ))}
            <Hint>% = share of open floor (excluding furniture). Widths are clear widths between obstacles.</Hint>
          </div>
        </>
      )}
      <Hint>Clear width = 2 × distance to the nearest wall or furniture. Door openings count as gaps; door swings are ignored. Assumes a Korean adult&apos;s shoulder width of about 0.41–0.45 m.</Hint>
    </div>
  );
}
