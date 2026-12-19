"use client";
import { useEffect, useRef } from "react";

export function Modal({ title, children, onClose, labelledBy = "modal-title" }: {
  title: string; children: React.ReactNode; onClose?: () => void; labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => prev?.focus?.();
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div
        ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelledBy}
        className="w-full max-w-md rounded-xl border border-line bg-panel p-5 shadow-2xl"
        onKeyDown={(e) => { if (e.key === "Escape" && onClose) { e.stopPropagation(); onClose(); } }}
      >
        <h2 id={labelledBy} className="mb-2 text-base font-semibold">{title}</h2>
        {children}
      </div>
    </div>
  );
}
