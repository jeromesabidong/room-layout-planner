"use client";
import type { ReactNode } from "react";
import { Logo } from "./Logo";

export type PanelId = "plan" | "tools" | "furniture" | "walk" | "props" | "settings";

const ICONS: Record<PanelId, ReactNode> = {
  plan: <><path d="M4 4h16v16H4z" /><path d="M4 12h8v8" /></>,
  tools: <path d="M5 3l14 7-6 2-2 6z" />,
  furniture: <><path d="M4 11V8a2 2 0 012-2h12a2 2 0 012 2v3" /><path d="M2 13a2 2 0 014 0v2h12v-2a2 2 0 014 0v5H2z" /></>,
  walk: <><circle cx="6" cy="18" r="2" /><circle cx="18" cy="6" r="2" /><path d="M8 18h6a3 3 0 000-6h-4a3 3 0 010-6h6" /></>,
  props: <><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></>,
};

export const NAV: { id: PanelId; label: string }[] = [
  { id: "plan", label: "Plan" },
  { id: "tools", label: "Tools" },
  { id: "furniture", label: "Furniture" },
  { id: "walk", label: "Walkpaths" },
  { id: "props", label: "Selected" },
  { id: "settings", label: "Settings" },
];

export function SideNav({ active, onSelect, badge, onHide }: { active: PanelId | null; onSelect: (id: PanelId) => void; badge?: PanelId | null; onHide: () => void }) {
  return (
    <nav aria-label="Planner sections" className="z-30 flex flex-none items-center gap-1 border-line bg-panel p-1.5 max-md:justify-around max-md:border-t md:w-[68px] md:flex-col md:border-r md:pt-3">
      <Logo size={36} className="mb-2 hidden flex-none md:block" />
      <button type="button" onClick={onHide} title="Hide sidebar ([)" aria-label="Hide sidebar"
        className="flex w-full cursor-pointer flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] font-medium text-muted hover:bg-hover hover:text-ink max-md:w-14 md:mb-1 md:border-b md:border-line md:pb-2">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /><path d="M16 9l-3 3 3 3" />
        </svg>
        Hide
      </button>
      {NAV.map((n) => {
        const on = active === n.id;
        return (
          <button
            key={n.id} type="button" onClick={() => onSelect(n.id)} aria-pressed={on} aria-label={n.label}
            className={`relative flex w-full cursor-pointer flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[11px] font-medium max-md:w-14 ${on ? "bg-accent/10 text-accent before:absolute before:-left-1.5 before:top-2 before:bottom-2 before:w-[3px] before:rounded-full before:bg-accent max-md:before:hidden" : "text-muted hover:bg-hover hover:text-ink"}`}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[n.id]}</svg>
            {n.label}
            {badge === n.id && <span className="absolute right-2.5 top-1 h-2 w-2 rounded-full bg-[#e0457b]" />}
          </button>
        );
      })}
    </nav>
  );
}
