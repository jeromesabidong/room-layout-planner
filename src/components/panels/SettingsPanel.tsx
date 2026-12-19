"use client";
import { useRef } from "react";
import { State } from "@/lib/planner/state";
import { usePlanner, useDocVersion, useUi } from "../PlannerContext";
import { Btn, Check, Field, Hint, PanelTitle, Row, Select, SubTitle } from "../ui";

export function SettingsPanel() {
  const { editor } = usePlanner();
  return editor ? <Body /> : null;
}

function Body() {
  const { editor, confirm, alert, consent, saveConsent, reopenConsent } = usePlanner();
  const ed = editor!;
  const ui = useUi(ed);
  useDocVersion();
  const { prefs } = State;
  const fileRef = useRef<HTMLInputElement>(null);
  const locked = ui.measure;

  const clear = async () => {
    if (await confirm({ title: "Clear everything?", message: "This removes the perimeter, walls, doors, furniture and rulers. You can undo it with Ctrl+Z.", confirmLabel: "Clear", danger: true })) ed.clearAll();
  };
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!(await confirm({ title: "Import layout?", message: "This replaces your current layout. You can undo it with Ctrl+Z.", confirmLabel: "Import" }))) return;
    try { await ed.importJson(f); } catch (err) { await alert("Could not import", (err as Error).message); }
  };

  return (
    <div>
      <PanelTitle>Settings</PanelTitle>
      <Row>
        <Field label="Units">
          <Select value={prefs.units} onChange={(v) => { prefs.units = v as "m" | "ft"; State.notify(); }}>
            <option value="m">Metric (m)</option><option value="ft">Imperial (ft)</option>
          </Select>
        </Field>
        <Field label="Snap">
          <Select value={String(prefs.snap)} onChange={(v) => { prefs.snap = parseFloat(v); State.notify(); }}>
            <option value="0">Off</option><option value="0.01">1 cm</option><option value="0.02">2 cm</option><option value="0.05">5 cm</option>
            <option value="0.1">10 cm</option><option value="0.25">25 cm</option><option value="0.5">50 cm</option>
          </Select>
        </Field>
      </Row>
      <Row>
        <Btn disabled={locked || !State.canUndo()} onClick={() => State.undo()}>Undo</Btn>
        <Btn disabled={locked || !State.canRedo()} onClick={() => State.redo()}>Redo</Btn>
        <Btn onClick={() => ed.fit()}>Fit view</Btn>
      </Row>

      <SubTitle>Files</SubTitle>
      <Row><Btn onClick={() => ed.exportJson()}>Export JSON</Btn><Btn disabled={locked} onClick={() => fileRef.current?.click()}>Import JSON</Btn></Row>
      <Row><Btn onClick={() => ed.exportSvg()}>Export SVG</Btn><Btn onClick={() => ed.exportPng()}>Export PNG</Btn></Row>
      <Row><Btn variant="danger" disabled={locked} onClick={clear}>Clear everything</Btn></Row>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={onFile} />

      <SubTitle>Privacy</SubTitle>
      <Row>
        <Check checked={!!consent?.storage} onChange={async (v) => {
          if (!v && !(await confirm({ title: "Stop saving?", message: "Your autosaved plan will be deleted from this browser. Export it first if you want to keep it.", confirmLabel: "Stop saving", danger: true }))) return;
          saveConsent({ v: 1, storage: v, analytics: !!consent?.analytics });
        }}>Save my plan on this device</Check>
      </Row>
      <Row><Check checked={!!consent?.analytics} onChange={(v) => saveConsent({ v: 1, storage: !!consent?.storage, analytics: v })}>Anonymous usage analytics</Check></Row>
      <Hint><button type="button" className="cursor-pointer underline" onClick={reopenConsent}>Review permissions</button></Hint>
    </div>
  );
}
