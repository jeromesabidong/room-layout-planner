# Room Layout Planner

A lightweight, top-view floor plan tool for answering one question: **"Will my furniture actually fit and can I still walk around it?"**

Enter an area, get a rough perimeter, shape it, add walls and doors, drop in furniture, and measure everything. It runs entirely in the browser: no server and no account. It was built for planning small homes and apartments (for example a Korean officetel studio) before buying furniture or committing to a layout.

![Studio layout in the planner](docs/preview.png)

*A 27 m² studio with a bathroom wall, doors, furniture, a rug, two ruler measurements, the furniture palette and the scale bar.*

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

Built with Next.js (App Router), React, TypeScript and Tailwind CSS. Everything still runs in the browser: no server, no account.

### Privacy & permissions

On first visit a popup asks what you allow:

- **Save my plan on this device**: autosave to localStorage. If declined, nothing is written and your plan is lost on close unless you export it.
- **Anonymous usage analytics**: Vercel Web Analytics and Speed Insights. They only load if you allow them (off by default under "Save my choices").

Your choice is remembered, and can be changed or reviewed under **Settings → Privacy**. Use **Export JSON** to keep or share a copy.

## Features

### Perimeter
- Generate a perimeter from a **total area** and a **width : depth ratio**, as a rectangle, L, U or T shape.
- Edit **width**, **depth** or **total area** directly.
- **Lock aspect ratio** or **lock area**: stretch one side and the other adjusts to keep the ratio or the area constant.
- **Flip** the whole layout horizontally or vertically.
- Drag any **edge** to stretch the layout, or drag a **corner** to reshape it.
- Make weird shapes: drag the **"+" dot** in the middle of an edge to pull out a new corner, or double-click an edge to add one. Double-click a corner to remove it.
- Edge lengths and the total area are shown on the plan and update live.

### Walls
- Draw interior walls with click-click chaining (default 7 cm thick, adjustable per wall).
- Walls **snap** to corners, wall ends, perimeter edges and other walls. Hold `Shift` for perfectly horizontal or vertical walls.
- Bend a wall: select it and drag its "+" dot, or double-click it, to add a joint. Joined segments move together; double-click a joint to merge them.

### Doors
- Click a wall or perimeter edge to place a door. Defaults follow typical sizes: 1.0 m for entrance doors, 0.9 m for room doors. Presets for bathroom (0.8 m) and utility (0.7 m) doors.
- Slide a door along its wall, flip the **swing** (`F`) and **hinge** (`H`) or double-click to flip the swing. The wall is cut open where the door is, with the swing arc drawn.

### Furniture and items
- A palette of ready-made shapes with a **preview on every card**: TV table, sofa, bed, desk, closet, small sofa, table (pill-shaped), toilet, washing machine, three kinds of divider (straight, rectangle, zig-zag), a **rug**, plus customisable **rectangle** and **L-shape** items.
- Drag, **rotate** (handle, `R`, or snap to right angles), resize, rename, recolour and duplicate.
- The custom rectangle has a handle on **each side**; the L-shape has a handle on **all six sides** with separate arm thicknesses and a mirror option.
- A **rug** always sits under other furniture: it never triggers the overlap warning and isn't counted as an obstacle in the walkpath heat map.
- Furniture that **overlaps** another piece turns grey with a red **!** badge, so you know it needs rearranging. Touching edges don't count.
- Items **stick flush to walls** (zero gap) when dragged near them. Hold `Alt` to place freely.

### Walkpaths heat map
Turn on **Walkpaths** to see where a person can walk comfortably, from green (spacious) to red (tight) and grey (no-go).

![Walkpaths heat map](docs/preview-walkpaths.png)

- Clear width at each point = 2 × the distance to the nearest wall or furniture. Door openings count as gaps.
- Bands are based on typical body width and circulation guidance: below 0.45 m a body doesn't fit; 0.45–0.60 m very tight; 0.60–0.75 m tight; 0.75–0.90 m passable; 0.90–1.20 m comfortable; 1.20 m and above spacious.
- A **tolerance slider** makes the thresholds stricter or more lenient, and the legend shows the share of open floor in each band.
- These are guidelines, not building-code checks. Door swings and chair pull-out space are not counted.

### Selecting and moving
- **Select tool** (`V`): click to select one item, wall or door. Drag on empty space to highlight everything inside a box (all furniture and rulers fully inside). Drag any highlighted piece to move the group, `Del` deletes them, `Esc` clears.
- **Move tool** (`H`): drag anywhere to pan the canvas without touching the plan. `Space`+drag and the middle mouse button pan from any tool.

### Measuring
- **Ruler tool** (`M`): click two points to drop a measurement with its distance labelled on the line. Rulers snap to corners, walls and edges, and can be moved, re-measured and deleted.
- **Measuring mode** locks the layout (perimeter, walls, doors, items) so only rulers can be edited. This is useful for double-checking dimensions without nudging anything.

### Views and files
- Grid with 10 cm, 1 m and 5 m lines; pan (`Space`+drag or middle mouse) and zoom (mouse wheel); **Fit view**.
- Snap steps from 1 cm to 50 cm, or off, for accurate placement.
- **Metric / imperial** toggle.
- **Undo / redo**, autosave, and **JSON** import/export.
- Export the plan as **SVG** or **PNG**.
- A side navigation with Plan, Tools, Furniture, Walkpaths, Selected and Settings sections. Hide the whole sidebar with `[`; a scale bar follows your zoom.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `V` / `H` / `W` / `D` / `M` | Select / Move (pan) / Wall / Door / Ruler tool |
| `Del` | Delete the selected element |
| `R` (`Shift+R`) | Rotate the selected item 15° (the other way) |
| `F` / `H` | Flip a selected door's swing / hinge |
| `Ctrl+D` | Duplicate the selected item |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| `Shift` (while drawing) | Straight walls and rulers |
| `Alt` (while dragging) | Disable wall snapping / right-angle snapping |
| `Esc` | Cancel the current action |
| `?` | Show the shortcuts guide |
| `[` | Show / hide the sidebar |

## Project layout

```
src/app/                      Next.js app (layout, page, global styles)
src/components/               React UI: side nav, panels, toolbar, consent/confirm dialogs
src/components/panels/        Plan, Tools, Furniture, Walkpaths, Selected, Settings
src/lib/planner/geometry.ts   pure geometry helpers (area, flip, door geometry, ...)
src/lib/planner/state.ts      document state, undo/redo, autosave (consent-gated), import/export
src/lib/planner/render.ts     builds the SVG for the plan
src/lib/planner/collision.ts   furniture overlap detection (drives the "!" warning)
src/lib/planner/walkpath.ts   walkpath (clear-width) heat map calculation
src/lib/planner/editor.ts     canvas editor: tools, pointer/keyboard interaction, layout operations
src/lib/consent.ts            stored privacy choices
docs/                         sample image
```

`editor.ts`, `geometry.ts`, `render.ts` and `walkpath.ts` were ported from the original vanilla-JS app and are still loosely typed (`@ts-nocheck`); the React layer is fully typed.

Everything is stored in metres internally; the unit toggle only changes how values are displayed and entered.
