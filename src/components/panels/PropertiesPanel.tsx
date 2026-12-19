"use client";
import { Geo } from "@/lib/planner/geometry";
import { DOOR_PRESETS } from "@/lib/planner/catalog";
import { usePlanner, useDocVersion, useUi } from "../PlannerContext";
import { Btn, CommitInput, Field, Hint, PanelTitle, Row, controlCls } from "../ui";

export function PropertiesPanel() {
  const { editor } = usePlanner();
  return editor ? <Body /> : null;
}

function Body() {
  const ed = usePlanner().editor!;
  const ui = useUi(ed);
  useDocVersion();
  const o = ed.getSel();
  const u = ed.units;
  const n = (v: number) => +u.toDisp(v).toFixed(2);
  const num = (label: string, f: string, v: number) => (
    <Field label={label}><CommitInput value={v} onCommit={(val) => ed.setField(f, val)} /></Field>
  );
  const ro = (label: string, v: string) => (
    <Field label={label}><input type="text" disabled value={v} className={`${controlCls} opacity-60`} /></Field>
  );

  return (
    <div>
      <PanelTitle>Selected</PanelTitle>
      {ui.multi.length > 0 ? (
        <>
          <p className="mb-2 text-[13px]">
            <b>{ui.multi.length}</b> selected: {ui.multi.filter((m) => m.k === "item").length} furniture, {ui.multi.filter((m) => m.k === "ruler").length} rulers
          </p>
          <Hint>Drag any selected piece to move them together. Esc clears the selection.</Hint>
          <Row className="mt-2"><Btn variant="danger" onClick={() => ed.deleteSel()}>Delete selected</Btn></Row>
        </>
      ) : !o || !ui.sel ? <Hint>Click an item, wall or door to edit it, or drag a box on the plan to select several.</Hint> : ui.sel.k === "item" ? (
        <>
          {ed.isOverlapping(o.id) && (
            <p role="alert" className="mb-3 flex gap-2 rounded border border-danger/30 bg-danger/5 p-2 text-xs text-danger">
              <b aria-hidden>!</b>This item overlaps another one. Move or resize it so they no longer overlap.
            </p>
          )}
          <Row><Field label="Label"><CommitInput type="text" value={o.label || ""} onCommit={(v) => ed.setField("label", v)} /></Field></Row>
          <Row>{num("Width", "w", n(o.w))}{num("Depth", "h", n(o.h))}</Row>
          {o.shape === "L" && (
            <>
              <Row>{num("Vertical arm", "arm", n(o.arm ?? 0))}{num("Horizontal arm", "arm2", n(o.arm2 || o.arm || 0))}</Row>
              <Row><Btn onClick={() => ed.action("mirror")}>Mirror</Btn></Row>
            </>
          )}
          <Row>
            {num("Rotation °", "rot", Math.round(o.rot))}
            <Field label="Color"><input type="color" value={o.color} className="h-7 w-full rounded border border-line bg-white p-0" onChange={(e) => ed.setField("color", e.target.value)} /></Field>
          </Row>
          <Row><Btn onClick={() => ed.action("rot")}>Rotate 90°</Btn><Btn onClick={() => ed.action("dup")}>Duplicate</Btn><Btn variant="danger" onClick={() => ed.action("del")}>Delete</Btn></Row>
        </>
      ) : ui.sel.k === "wall" ? (
        <>
          <Row>{num("Thickness", "t", n(o.t))}{ro("Length", u.fmt(Geo.dist(o.a, o.b)))}</Row>
          <Row><Btn variant="danger" onClick={() => ed.action("del")}>Delete wall</Btn></Row>
        </>
      ) : ui.sel.k === "ruler" ? (
        <>
          <Row>{ro("Distance", u.fmt(Geo.dist(o.a, o.b)))}</Row>
          <Row><Btn variant="danger" onClick={() => ed.action("del")}>Delete ruler</Btn></Row>
        </>
      ) : (
        <>
          <Row>
            {num("Door width", "w", n(o.w))}
            <Field label="Preset">
              <select className={controlCls} value={DOOR_PRESETS.find(([, v]) => Math.abs(o.w - v) < 1e-6)?.[1].toString() ?? ""}
                onChange={(e) => e.target.value && ed.setField("w", String(n(parseFloat(e.target.value))))}>
                <option value="">Custom</option>
                {DOOR_PRESETS.map(([name, v]) => <option key={name} value={v}>{name} ({n(v)})</option>)}
              </select>
            </Field>
          </Row>
          <Row><Btn onClick={() => ed.action("swing")}>Flip swing</Btn><Btn onClick={() => ed.action("hinge")}>Flip hinge</Btn></Row>
          <Row><Btn variant="danger" onClick={() => ed.action("del")}>Delete door</Btn></Row>
        </>
      )}
    </div>
  );
}
