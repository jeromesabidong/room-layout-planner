"use client";
import { useEffect, useRef, useState } from "react";
import { PlannerProvider, usePlanner, useUi } from "./PlannerContext";
import { SideNav, NAV, type PanelId } from "./SideNav";
import { Toolbar } from "./Toolbar";
import { Logo } from "./Logo";
import { ShortcutsGuide } from "./ShortcutsGuide";
import { ScaleBar } from "./ScaleBar";
import { PlanPanel } from "./panels/PlanPanel";
import { ToolsPanel } from "./panels/ToolsPanel";
import { FurniturePanel } from "./panels/FurniturePanel";
import { WalkPanel } from "./panels/WalkPanel";
import { PropertiesPanel } from "./panels/PropertiesPanel";
import { SettingsPanel } from "./panels/SettingsPanel";

const PANELS: Record<PanelId, React.ComponentType> = {
  plan: PlanPanel, tools: ToolsPanel, furniture: FurniturePanel, walk: WalkPanel, props: PropertiesPanel, settings: SettingsPanel,
};

function Status() {
  const ed = usePlanner().editor!;
  const ui = useUi(ed);
  if (!ui.status) return null;
  return (
    <div className={`pointer-events-none absolute bottom-3 left-3 rounded border px-2 py-1 text-xs ${ui.measure ? "border-[#d6336c] bg-[#d6336c] text-white" : "border-line bg-panel/90 text-muted"}`}>{ui.status}</div>
  );
}

function Scale() {
  const ed = usePlanner().editor!;
  return <ScaleBar pxPerMeter={useUi(ed).scale} />;
}

function Shell() {
  const { registerCanvas, editor } = usePlanner();
  const svgRef = useRef<SVGSVGElement>(null);
  const [panel, setPanel] = useState<PanelId | null>("plan");
  const [open, setOpen] = useState(true);

  // "[" toggles the sidebar (ignored while typing or when a dialog is open)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "[" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable || document.querySelector('[role="dialog"]')) return;
      setOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => (svgRef.current ? registerCanvas(svgRef.current) : undefined), [registerCanvas]);

  const hasSel = editor ? !!editor.getUi().sel || editor.getUi().multi.length > 0 : false;
  const Panel = panel ? PANELS[panel] : null;

  return (
    <div className="relative flex h-dvh flex-col-reverse md:flex-row">
      {open && <SideNav active={panel} onSelect={(id) => setPanel((p) => (p === id ? null : id))} badge={hasSel && panel !== "props" ? "props" : null} onHide={() => setOpen(false)} />}
      {open && Panel && (
        <aside aria-label={NAV.find((n) => n.id === panel)?.label}
          className="z-20 flex-none overflow-y-auto border-line bg-panel p-3.5 pb-6 md:w-[300px] md:border-r max-md:absolute max-md:inset-x-0 max-md:bottom-[60px] max-md:max-h-[55%] max-md:rounded-t-xl max-md:border-t max-md:shadow-[0_-8px_24px_rgba(0,0,0,.12)]">
          <Panel />
        </aside>
      )}
      <main className="relative min-w-0 flex-1">
        <svg id="canvas" ref={svgRef} xmlns="http://www.w3.org/2000/svg" className="block h-full w-full bg-[#fdfdfb]" />
        {!open && (
          <button type="button" onClick={() => setOpen(true)} title="Show sidebar ([)" aria-label="Show sidebar"
            className="absolute left-3 top-3 z-10 flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-panel/90 py-1 pl-1 pr-2.5 text-xs font-medium text-ink shadow-sm hover:bg-panel">
            <Logo size={26} />Menu
          </button>
        )}
        {editor && <><Toolbar /><ShortcutsGuide /><Status /><Scale /></>}
      </main>
    </div>
  );
}

export function PlannerApp() {
  return <PlannerProvider><Shell /></PlannerProvider>;
}
