import type { Lights, Mode } from '../domain/lighting';
import type { Region } from '../domain/muscles';

/** Pixels from the centre of the body element, with y pointing down. */
export interface Pt { x: number; y: number }
export interface Size { w: number; h: number }
/** Scale 1 to 5, and how far the picture has moved from the centre. */
export interface Zoom { scale: number; x: number; y: number }

export const WHOLE_BODY: Zoom = { scale: 1, x: 0, y: 0 };

/** One way of drawing the body. */
export interface BodyView {
  el: HTMLElement;
  paint(l: Lights, m: Mode): void;
  setZoom(z: Zoom): void;
  resize(): void;
  destroy(): void;
  /** The muscle drawn at a point, if any. */
  regionAt(p: Pt): Region | null;
  /** Turns one muscle green; null restores its colour. */
  select(r: Region | null): void;
}

/** Each pair runs from the faintest lit tint to full strength. */
export const COLOURS: Record<Mode, { main: [string, string]; help: [string, string]; labels: [string, string] }> = {
  trained: { main: ['#e8a6ac', '#c4143a'], help: ['#ecdcae', '#e8a313'], labels: ['Worked directly', 'Helped'] },
  stretched: { main: ['#a9bdf0', '#1d4fd8'], help: ['#d3c6ee', '#9468d8'], labels: ['Main stretch', 'Also stretched'] },
};
export const UNLIT = '#a5c0c5';
export const SELECTED = '#0f9d4c';
