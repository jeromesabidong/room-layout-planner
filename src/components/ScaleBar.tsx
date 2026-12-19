"use client";
import { FT } from "@/lib/planner/editor";
import { State } from "@/lib/planner/state";
import { useDocVersion } from "./PlannerContext";

const STEPS = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50];

/** Length marker that follows the zoom, so the plan can be read like a drawing. `pxPerMeter` comes from the editor. */
export function ScaleBar({ pxPerMeter }: { pxPerMeter: number }) {
  useDocVersion();
  const metric = State.prefs.units === "m";
  const unit = metric ? 1 : FT;
  const px = (v: number) => v * unit * pxPerMeter;
  const len = STEPS.find((v) => px(v) >= 70) ?? STEPS[STEPS.length - 1];
  const w = Math.round(px(len));
  const label = metric ? (len < 1 ? `${Math.round(len * 100)} cm` : `${len} m`) : `${len} ft`;
  return (
    <div className="pointer-events-none absolute bottom-3 right-3 z-10 flex flex-col items-end gap-1 text-xs text-muted" aria-hidden>
      <span className="font-medium text-ink">{label}</span>
      <svg width={w + 2} height="8" className="overflow-visible">
        <path d={`M1 0v8M${w + 1} 0v8M1 4h${w}`} stroke="#1d2b33" strokeWidth="1.5" fill="none" />
      </svg>
    </div>
  );
}
