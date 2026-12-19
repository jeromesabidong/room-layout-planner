"use client";
import { createContext, useCallback, useContext, useRef, useState, useSyncExternalStore } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { createEditor } from "@/lib/planner/editor";
import { State } from "@/lib/planner/state";
import { readConsent, writeConsent, type Consent } from "@/lib/consent";
import { ConsentDialog } from "./ConsentDialog";
import { ConfirmDialog, type ConfirmOptions } from "./ConfirmDialog";

type Editor = ReturnType<typeof createEditor>;

interface Ctx {
  editor: Editor | null;
  consent: Consent | null;
  registerCanvas: (svg: SVGSVGElement) => () => void;
  saveConsent: (c: Consent) => void;
  reopenConsent: () => void;
  confirm: (o: ConfirmOptions) => Promise<boolean>;
  alert: (title: string, message: string) => Promise<void>;
}

const PlannerCtx = createContext<Ctx | null>(null);

export function usePlanner() {
  const c = useContext(PlannerCtx);
  if (!c) throw new Error("usePlanner must be used inside <PlannerProvider>");
  return c;
}

/** Re-renders on every document/prefs change; read `State.doc` / `State.prefs` afterwards. */
export function useDocVersion() {
  return useSyncExternalStore(State.subscribe, State.getVersion, () => 0);
}

export function useUi(editor: Editor) {
  return useSyncExternalStore(editor.subscribeUi, editor.getUi, editor.getUi);
}

export function PlannerProvider({ children }: { children: React.ReactNode }) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [consent, setConsent] = useState<Consent | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const editorRef = useRef<Editor | null>(null);

  const registerCanvas = useCallback((svg: SVGSVGElement) => {
    const stored = readConsent();
    setConsent(stored);
    setConsentOpen(!stored);
    let restored = false;
    if (stored?.storage) {
      restored = State.load();
      State.setPersist(true);
    }
    const ed = createEditor(svg);
    editorRef.current = ed;
    ed.init(restored);
    setEditor(ed);
    return () => { ed.destroy(); editorRef.current = null; setEditor(null); };
  }, []);

  const saveConsent = useCallback((c: Consent) => {
    const prev = readConsent();
    writeConsent(c);
    setConsent(c);
    setConsentOpen(false);
    if (c.storage && !prev?.storage) {
      // Opting in: pick up a previously saved plan if there is one, otherwise start saving the current one.
      const restored = State.load();
      State.setPersist(true);
      if (restored) { State.notify(); editorRef.current?.fit(); }
      else State.notify();
    } else if (!c.storage) {
      State.setPersist(false);
      if (prev?.storage) State.clearSaved();
    }
  }, []);

  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setDialog({ ...o, resolve })), []);
  const alert = useCallback((title: string, message: string) =>
    new Promise<void>((resolve) => setDialog({ title, message, confirmLabel: "OK", hideCancel: true, resolve: () => resolve() })), []);

  const close = (v: boolean) => { dialog?.resolve(v); setDialog(null); };

  return (
    <PlannerCtx.Provider value={{ editor, consent, registerCanvas, saveConsent, reopenConsent: () => setConsentOpen(true), confirm, alert }}>
      {children}
      {consentOpen && <ConsentDialog initial={consent} onSave={saveConsent} onClose={consent ? () => setConsentOpen(false) : undefined} />}
      {dialog && <ConfirmDialog {...dialog} onClose={close} />}
      {consent?.analytics && <><Analytics /><SpeedInsights /></>}
    </PlannerCtx.Provider>
  );
}
