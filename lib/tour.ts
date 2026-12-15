/**
 * Pure helpers for the homepage build tour (components/tour/BuildTour.tsx).
 * No DOM access here, so they can be exercised in isolation.
 */

export const TOUR_TOTAL_MS = 45_000;
export const TOUR_SLOT_MIN_MS = 1_500;
export const TOUR_SLOT_MAX_MS = 6_000;
export const TOUR_LABEL_MAX = 70;
/** Share of a slot the label typing may take. */
export const TOUR_TYPING_SHARE = 0.4;

export type TourSpeed = 1 | 2;

export interface Point {
  x: number;
  y: number;
}

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}

/** Per-step slot (ms at 1x): total / steps, clamped to 1.5–6 s. */
export function slotMs(stepCount: number, totalMs: number = TOUR_TOTAL_MS): number {
  if (stepCount <= 0) return TOUR_SLOT_MAX_MS;
  return clamp(totalMs / stepCount, TOUR_SLOT_MIN_MS, TOUR_SLOT_MAX_MS);
}

/** Split a slot evenly across `hops` cursor moves; returns each hop's start offset. */
export function hopOffsets(slot: number, hops: number): number[] {
  if (hops <= 0) return [];
  const each = slot / hops;
  return Array.from({ length: hops }, (_, i) => i * each);
}

export function nextSpeed(speed: TourSpeed): TourSpeed {
  return speed === 1 ? 2 : 1;
}

/** Truncate with an ellipsis so the result is at most `max` characters. */
export function truncateLabel(text: string, max: number = TOUR_LABEL_MAX): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

/** Characters of a label revealed after `elapsed` ms of a slot. */
export function typedChars(
  length: number,
  elapsed: number,
  slot: number,
  share: number = TOUR_TYPING_SHARE,
): number {
  const duration = slot * share;
  if (duration <= 0 || elapsed >= duration) return length;
  if (elapsed <= 0) return 0;
  return Math.min(length, Math.ceil((elapsed / duration) * length));
}

/** Small per-role offset so cursors of different roles do not overlap. */
export function roleOffset(roleIndex: number): Point {
  return { x: roleIndex * 18, y: roleIndex * 14 };
}

export interface TargetPointOptions {
  /** Fraction of the rect width from its left edge. */
  fx?: number;
  /** Pixels below the rect's top edge. */
  dy?: number;
  offset?: Point;
  /** Keep-out margin from viewport edges. */
  margin?: number;
  /** Space reserved at the viewport bottom (e.g. the tour bar). */
  bottomInset?: number;
}

/**
 * A point inside the visible part of `rect` (30% from left, 120px from top
 * by default), clamped into the viewport.
 */
export function targetPoint(
  rect: RectLike,
  viewport: Viewport,
  { fx = 0.3, dy = 120, offset = { x: 0, y: 0 }, margin = 12, bottomInset = 0 }: TargetPointOptions = {},
): Point {
  const visTop = Math.max(rect.top, 0);
  const visBottom = Math.min(rect.top + rect.height, viewport.height - bottomInset);
  const visLeft = Math.max(rect.left, 0);
  const visRight = Math.min(rect.left + rect.width, viewport.width);

  let x = rect.left + rect.width * fx + offset.x;
  let y = rect.top + dy + offset.y;
  // Into the visible part of the rect first (when it has one)…
  if (visRight > visLeft) x = clamp(x, visLeft + margin, visRight - margin);
  if (visBottom > visTop) y = clamp(y, visTop + margin, visBottom - margin);
  // …then into the viewport.
  x = clamp(x, margin, viewport.width - margin - 24);
  y = clamp(y, margin, viewport.height - bottomInset - margin - 24);
  return { x, y };
}

/** Top-left position for a box placed near `anchor`, kept inside the viewport. */
export function placeNear(
  anchor: Point,
  box: { width: number; height: number },
  viewport: Viewport,
  { dx = 26, dy = 30, margin = 8, bottomInset = 0 } = {},
): Point {
  let x = anchor.x + dx;
  let y = anchor.y + dy;
  // Flip above the cursor if it would run into the bottom inset.
  if (y + box.height > viewport.height - bottomInset - margin) {
    y = anchor.y - box.height - 10;
  }
  x = clamp(x, margin, viewport.width - box.width - margin);
  y = clamp(y, margin, viewport.height - bottomInset - box.height - margin);
  return { x, y };
}
