"use client";
import { useEffect, useRef, useState } from "react";
import { Geo } from "@/lib/planner/geometry";
import { State } from "@/lib/planner/state";
import { usePlanner, useDocVersion, useUi } from "../PlannerContext";
import { Btn, Check, CommitInput, Field, Hint, PanelTitle, Row, Select, SubTitle, controlCls } from "../ui";

export function PlanPanel() {
  const { editor } = usePlanner();
  return editor ? <PlanBody /> : null;
}

function PlanBody() {
  const { editor, confirm } = usePlanner();
  const ed = editor!;
  const ui = useUi(ed);
  useDocVersion();
  const { doc, prefs } = State;
  const u = ed.units;
  const has = doc.perimeter.length >= 3;
  const bb = Geo.bbox(doc.perimeter);
  const total = has ? +u.areaDisp(Geo.area(doc.perimeter)).toFixed(2) : "";
  const unitLabel = u.isM() ? "m²" : "ft²";

  const [area, setArea] = useState(String(+u.areaDisp(100).toFixed(1)));
  const [ratio, setRatio] = useState("1.5");
  const [shape, setShape] = useState("rect");
  const areaFocused = useRef(false);
  // keep the generator's area in step with the current plan, as long as the user isn't typing in it
  useEffect(() => { if (has && !areaFocused.current) setArea(String(total)); }, [has, total]);

  const generate = async () => {
    const a = parseFloat(area), r = parseFloat(ratio);
    if (!(a > 0) || !(r > 0)) return;
    if (ed.hasHostedContent() && !(await confirm({
      title: "Replace perimeter?", message: "Generating a new perimeter removes existing walls and doors. Furniture is kept.", confirmLabel: "Generate",
    }))) return;
    ed.generate(shape, a, r);
  };

  return (
    <div>
      <PanelTitle>Perimeter</PanelTitle>
      <Row>
        <Field label="Area">
          <div className="flex items-center gap-1.5">
            <input type="number" min={1} step="any" value={area} className={controlCls}
              onFocus={() => { areaFocused.current = true; }} onBlur={() => { areaFocused.current = false; }}
              onChange={(e) => setArea(e.target.value)} />
            <span className="text-muted">{unitLabel}</span>
          </div>
        </Field>
      </Row>
      <Row>
        <Field label="Ratio W:D">
          <input type="number" min={0.1} step={0.05} value={ratio} onChange={(e) => setRatio(e.target.value)} className={controlCls} />
        </Field>
        <Field label="Shape">
          <Select value={shape} onChange={setShape}>
            <option value="rect">Rectangle</option><option value="L">L-shape</option><option value="U">U-shape</option><option value="T">T-shape</option>
          </Select>
        </Field>
      </Row>
      <Btn variant="primary" disabled={ui.measure} onClick={generate}>Generate perimeter</Btn>

      <SubTitle>Dimensions</SubTitle>
      <fieldset disabled={ui.measure} className="min-w-0 border-0 p-0 disabled:opacity-45">
        <Row>
          <Field label="Width"><CommitInput value={has ? +u.toDisp(bb.w).toFixed(2) : ""} onCommit={(v) => ed.dimChange("w", parseFloat(v))} /></Field>
          <Field label="Depth"><CommitInput value={has ? +u.toDisp(bb.h).toFixed(2) : ""} onCommit={(v) => ed.dimChange("d", parseFloat(v))} /></Field>
        </Row>
        <Row>
          <Check checked={prefs.ratioLocked && !prefs.areaLocked} onChange={(v) => { prefs.ratioLocked = v; if (v) prefs.areaLocked = false; State.notify(); }}>Lock aspect ratio</Check>
          <Check checked={!!prefs.areaLocked} onChange={(v) => { prefs.areaLocked = v; State.notify(); }}>Lock area</Check>
        </Row>
        <Row>
          <Field label={`Total area (${unitLabel})`}>
            <CommitInput value={total} disabled={!!prefs.areaLocked} onCommit={(v) => ed.setTotalArea(parseFloat(v))} />
          </Field>
        </Row>
        <Row>
          <Btn onClick={() => ed.flip("h")}>⇆ Flip horizontal</Btn>
          <Btn onClick={() => ed.flip("v")}>⇅ Flip vertical</Btn>
        </Row>
      </fieldset>
      <Hint>Drag red corner dots to reshape. Double-click an edge to add a corner, double-click a corner to remove it.</Hint>
    </div>
  );
}
