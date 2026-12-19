export type Pt = { x: number; y: number };
export type Host = { k: 'p'; i: number } | { k: 'w'; id: string };

export interface Wall { id: string; a: Pt; b: Pt; t: number }
export interface Door { id: string; host: Host; t: number; w: number; swing: number; hinge: number }
export interface Item {
  id: string; name: string; label: string; shape: string;
  x: number; y: number; w: number; h: number; rot: number; color: string;
  arm?: number; arm2?: number; mirror?: boolean;
}
export interface Ruler { id: string; a: Pt; b: Pt }

export interface Doc {
  perimeter: Pt[]; walls: Wall[]; doors: Door[]; items: Item[]; rulers: Ruler[]; nextId: number;
}
export interface Prefs {
  units: 'm' | 'ft'; ratioLocked: boolean; areaLocked?: boolean; snap: number; walk: boolean; walkTol: number;
}
export type Tool = 'move' | 'select' | 'wall' | 'door' | 'ruler';
export type Selection = { k: 'item' | 'wall' | 'door' | 'ruler'; id: string } | null;

/** The selected element; which fields exist depends on `Selection.k`. */
export type SelObj = Item & Wall & Door & Ruler;
