"use client";
import { useEffect, useRef, useState } from "react";

export const SHORTCUTS: [string, string][] = [
  ["V / H / W / D / M", "Select / Move (pan) / Wall / Door / Ruler"],
  ["Del", "Delete selection"],
  ["Drag empty space (Select)", "Highlight furniture & rulers in a box"],
  ["R · Shift+R", "Rotate item 15° (other way)"],
  ["F / H", "Flip door swing / hinge"],
  ["Ctrl+D", "Duplicate item"],
  ["Ctrl+Z · Ctrl+Shift+Z", "Undo / redo"],
  ["Shift", "Straight walls and rulers"],
  ["Alt (dragging)", "Disable snapping"],
  ["Space+drag · wheel", "Pan · zoom (or use Move)"],
  ["Esc", "Cancel current action"],
  ["[", "Show / hide sidebar"],
];

/** Subtle keyboard-shortcut guide pinned to the canvas's top-right corner. Toggle with the button or "?". */
export function ShortcutsGuide() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "Escape") setOpen(false);
      else if (e.key === "?" && !/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) && !t.isContentEditable && !document.querySelector('[role="dialog"]')) setOpen((o) => !o);
    };
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onDown); };
  }, []);

  return (
    <div ref={ref} className="absolute right-3 top-3 z-10 flex flex-col items-end gap-1.5">
      <button type="button" aria-expanded={open} aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" onClick={() => setOpen((o) => !o)}
        className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs shadow-sm ${open ? "border-accent bg-accent/10 text-accent" : "border-line bg-panel/80 text-muted hover:bg-panel hover:text-ink"}`}>
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />
        </svg>
        <span className="max-sm:hidden">Shortcuts</span>
        <kbd>?</kbd>
      </button>
      {open && (
        <div role="region" aria-label="Keyboard shortcuts" className="w-[25rem] max-w-[calc(100vw-1.5rem)] rounded-lg border border-line bg-panel/95 p-3 shadow-lg">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            {SHORTCUTS.map(([k, d]) => (<div key={k} className="contents"><dt className="font-medium text-ink">{k}</dt><dd className="text-muted">{d}</dd></div>))}
            <div className="contents"><dt className="font-medium text-ink">?</dt><dd className="text-muted">Show / hide this guide</dd></div>
          </dl>
        </div>
      )}
    </div>
  );
}
