"use client";
import { State } from "@/lib/planner/state";
import { usePlanner, useDocVersion, useUi } from "./PlannerContext";
import { TOOLS } from "./panels/ToolsPanel";

export function Toolbar() {
  const { editor } = usePlanner();
  return editor ? <Body /> : null;
}

function Body() {
  const ed = usePlanner().editor!;
  const ui = useUi(ed);
  useDocVersion();
  const b = "cursor-pointer rounded px-2.5 py-1 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-line bg-panel/95 p-1 shadow-[0_1px_2px_rgba(29,43,51,.08)]">
      {TOOLS.map((t) => (
        <button key={t.id} type="button" title={`${t.label} (${t.key})`} disabled={ui.measure && (t.id === "wall" || t.id === "door")} onClick={() => ed.setTool(t.id)}
          className={`${b} flex items-center gap-1.5 ${ui.tool === t.id ? "bg-ink text-white [&_kbd]:border-white/30 [&_kbd]:bg-transparent [&_kbd]:text-white/70" : "text-ink hover:bg-hover"}`}>
          {t.label}
          <kbd>{t.key}</kbd>
        </button>
      ))}
      <span className="mx-1 h-4 w-px bg-line" />
      <button type="button" title="Undo (Ctrl+Z)" className={`${b} text-ink hover:bg-hover`} disabled={ui.measure || !State.canUndo()} onClick={() => State.undo()}>↶</button>
      <button type="button" title="Redo (Ctrl+Shift+Z)" className={`${b} text-ink hover:bg-hover`} disabled={ui.measure || !State.canRedo()} onClick={() => State.redo()}>↷</button>
      <button type="button" title="Fit view" className={`${b} text-ink hover:bg-hover`} onClick={() => ed.fit()}>Fit</button>
    </div>
  );
}
