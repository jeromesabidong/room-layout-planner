"use client";
import type { Tool } from "@/lib/planner/types";
import { HINTS } from "@/lib/planner/catalog";
import { usePlanner, useUi } from "../PlannerContext";
import { Btn, Hint, PanelTitle, SubTitle } from "../ui";
import { SHORTCUTS } from "../ShortcutsGuide";

export const TOOLS: { id: Tool; label: string; key: string }[] = [
  { id: "select", label: "Select", key: "V" },
  { id: "move", label: "Move", key: "H" },
  { id: "wall", label: "Wall", key: "W" },
  { id: "door", label: "Door", key: "D" },
  { id: "ruler", label: "Ruler", key: "M" },
];

export function ToolsPanel() {
  const { editor } = usePlanner();
  return editor ? <Body /> : null;
}

function Body() {
  const ed = usePlanner().editor!;
  const ui = useUi(ed);
  return (
    <div>
      <PanelTitle>Tools</PanelTitle>
      <label className="mb-2 flex flex-wrap items-center gap-1.5 text-ink">
        <input type="checkbox" checked={ui.measure} onChange={(e) => ed.setMeasure(e.target.checked)} />
        <span>Measuring mode</span>
        <small className="basis-full pl-[22px] text-muted">layout locked, only rulers move</small>
      </label>
      <div className="flex gap-1.5">
        {TOOLS.map((t) => (
          <Btn key={t.id} variant={ui.tool === t.id ? "active" : "default"} title={t.key} disabled={ui.measure && (t.id === "wall" || t.id === "door")} onClick={() => ed.setTool(t.id)}>{t.label}</Btn>
        ))}
      </div>
      <Hint>{HINTS[ui.tool]}</Hint>
      <SubTitle>Keyboard shortcuts</SubTitle>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {SHORTCUTS.map(([k, d]) => (<div key={k} className="contents"><dt className="font-medium text-ink">{k}</dt><dd className="text-muted">{d}</dd></div>))}
      </dl>
    </div>
  );
}
