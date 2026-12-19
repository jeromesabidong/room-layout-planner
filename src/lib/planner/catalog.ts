import type { Tool } from './types';

export interface CatalogEntry { name: string; w: number; h: number; color: string; shape?: string; arm?: number; arm2?: number }

export const CATALOG: CatalogEntry[] = [
  { name: 'TV table', w: 0.3, h: 1.2, color: '#c8b6a6' },
  { name: 'Sofa', w: 0.85, h: 1.2, color: '#e3c9a8' },
  { name: 'Bed', w: 1.2, h: 2.0, color: '#c9d6f0' },
  { name: 'Desk', w: 0.7, h: 1.0, color: '#d9c7a3' },
  { name: 'Closet', w: 0.6, h: 0.81, color: '#c8b6a6' },
  { name: 'Sofa (small)', w: 0.6, h: 1.0, color: '#e3c9a8' },
  { name: 'Table', w: 0.52, h: 0.9, shape: 'pill', color: '#d9c7a3' },
  { name: 'Toilet', w: 0.38, h: 0.7, shape: 'toilet', color: '#e8f1f4' },
  { name: 'Washing machine', w: 0.6, h: 0.55, color: '#dfe6ee' },
  { name: 'Divider (straight)', w: 1.06, h: 0.04, color: '#6f7f8a' },
  { name: 'Divider (rectangle)', w: 1.06, h: 0.4, color: '#cfd8dc' },
  { name: 'Divider (zig-zag)', w: 1.06, h: 0.12, shape: 'zigzag', color: '#6f7f8a' },
  { name: 'Rug', w: 2.0, h: 1.4, shape: 'rug', color: '#b9c9bd' },
  { name: 'Rectangle (custom)', w: 1.2, h: 0.8, shape: 'box', color: '#e6e0d4' },
  { name: 'L-shape (custom)', w: 1.8, h: 1.4, shape: 'L', arm: 0.6, arm2: 0.6, color: '#d8cfe6' },
];

export const HINTS: Record<Tool, string> = {
  select: 'Click to select one item, wall or door and drag it; drag red corners or a perimeter edge to reshape. Drag on empty space to highlight everything inside the box (furniture and rulers), then drag any highlighted piece to move them together or press Del. Double-click an edge/wall to add a corner. Pan with the Move tool (H) or Space+drag.',
  move: 'Drag anywhere to move the canvas. Scroll to zoom. Nothing on the plan is changed. Press V to go back to Select.',
  wall: 'Click to start a wall, click again to place it (chains). Right-click / Esc to finish. Shift = straight.',
  ruler: 'Click two points to add a measurement. Snaps to corners, walls and edges; Shift = straight. Esc cancels; select a ruler to move or delete it.',
  door: 'Click on a wall or perimeter edge to place a door. Then F flips the swing (in/out), H flips the hinge side.',
};

export const DOOR_PRESETS: [string, number][] = [['Entrance', 1.0], ['Room', 0.9], ['Bathroom', 0.8], ['Utility/closet', 0.7]];
