"use client";
import { useState } from "react";
import type { Consent } from "@/lib/consent";
import { Modal } from "./Modal";
import { Btn } from "./ui";

function Option({ title, desc, checked, onChange }: { title: string; desc: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3 hover:bg-hover">
      <input type="checkbox" className="mt-0.5 h-4 w-4" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-[13px] font-medium text-ink">{title}</span>
        <span className="block text-xs text-muted">{desc}</span>
      </span>
    </label>
  );
}

export function ConsentDialog({ initial, onSave, onClose }: { initial: Consent | null; onSave: (c: Consent) => void; onClose?: () => void }) {
  const [storage, setStorage] = useState(initial?.storage ?? true);
  const [analytics, setAnalytics] = useState(initial?.analytics ?? false);
  return (
    <Modal title="Your privacy & permissions" onClose={onClose} labelledBy="consent-title">
      <p className="mb-3 text-[13px] text-muted">
        Room Layout Planner runs in your browser: there is no account and no server stores your plan. Choose what you are comfortable with. You can change this any time under Settings.
      </p>
      <div className="mb-4 flex flex-col gap-2">
        <Option title="Save my plan on this device" desc="Autosaves your layout and preferences in this browser (localStorage). If off, your plan is lost when you close the tab, unless you export it." checked={storage} onChange={setStorage} />
        <Option title="Anonymous usage analytics" desc="Vercel Web Analytics and Speed Insights: page views and performance, no cookies, no plan data. Off unless you allow it." checked={analytics} onChange={setAnalytics} />
      </div>
      <div className="flex gap-2">
        <Btn data-autofocus variant="active" onClick={() => onSave({ v: 1, storage: true, analytics: true })}>Allow all</Btn>
        <Btn onClick={() => onSave({ v: 1, storage, analytics })}>Save my choices</Btn>
      </div>
      <p className="mt-2 text-[11px] text-muted">Your choice itself is remembered in this browser so we don&apos;t ask again.</p>
    </Modal>
  );
}
