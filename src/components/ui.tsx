"use client";
import { useRef, useState } from "react";

export const controlCls = "w-full rounded border border-line bg-white px-2 py-[5px] text-ink disabled:opacity-50";
const control = controlCls;

export function Row({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mb-2 flex flex-wrap items-end gap-2 ${className}`}>{children}</div>;
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex min-w-20 flex-1 flex-col gap-0.5 text-xs text-muted">{label}{children}</label>;
}

export function Check({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <label className="flex flex-1 items-center gap-1.5 text-xs text-ink">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mt-1.5 text-[11.5px] text-muted">{children}</p>;
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "default" | "primary" | "danger" | "active" };
export function Btn({ variant = "default", className = "", ...p }: BtnProps) {
  const v = {
    default: "border-line bg-white text-ink hover:border-edge hover:bg-hover",
    primary: "w-full border-accent bg-accent text-white hover:bg-accent-hover",
    active: "border-accent bg-accent text-white",
    danger: "border-line bg-white text-danger hover:border-edge hover:bg-hover",
  }[variant];
  return <button type="button" {...p} className={`flex-1 cursor-pointer rounded border px-2.5 py-1.5 disabled:cursor-not-allowed disabled:opacity-50 ${v} ${className}`} />;
}

/** Number/text input that commits on blur or Enter (like a native `change` event) instead of on every keystroke. */
export function CommitInput({ value, onCommit, type = "number", disabled, min, step = "any" }: {
  value: string | number; onCommit: (v: string) => void; type?: "number" | "text"; disabled?: boolean; min?: number; step?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const commit = () => {
    if (draft !== null && draft !== String(value)) onCommit(draft);
    setDraft(null);
  };
  return (
    <input
      ref={ref} type={type} min={min} step={type === "number" ? step : undefined} disabled={disabled} className={control}
      value={draft ?? String(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") { commit(); ref.current?.blur(); } if (e.key === "Escape") { setDraft(null); ref.current?.blur(); } }}
    />
  );
}

export function Select({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return <select className={control} value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>;
}

export function PanelTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 text-[15px] font-semibold text-ink">{children}</h2>;
}

export function SubTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-2 mt-5 border-t border-line pt-4 text-[13px] font-semibold text-ink">{children}</h3>;
}
