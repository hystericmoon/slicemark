/*
 * The sums behind "Trim it": which parts are taken out, and which part of the
 * video the strip shows. Plain functions, no React. All times are in seconds.
 * See docs/start-screen/TRIM.md for the rules.
 */
import type { Range } from '../../utils/jobs';

/** A piece that stays is at least this long. */
export const MIN_KEEP = 0.3;
/** A gap dragged smaller than this closes. */
export const MIN_GAP = 0.2;
/** The closest zoom shows this much. */
export const CLOSEST = 6;
/** Shorter videos need no zoom. */
const ZOOM_FROM = 12;

export type Side = 'start' | 'end';
/** One end of the piece `i` that stays. */
export interface Edge {
  i: number;
  side: Side;
}

const EPS = 1e-6;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round = (n: number) => Math.round(n * 1000) / 1000;

/** The stretches of 0..duration not covered by `ranges` (sorted). Used both ways round. */
function complement(ranges: Range[], duration: number): Range[] {
  const out: Range[] = [];
  let at = 0;
  for (const [a, b] of ranges) {
    if (a - at > EPS) out.push([at, a]);
    at = Math.max(at, b);
  }
  if (duration - at > EPS) out.push([at, duration]);
  return out;
}

/** The pieces that stay. */
export const keptOf = (cuts: Range[], duration: number): Range[] => complement(cuts, duration);

export const lengthOf = (ranges: Range[]) => ranges.reduce((sum, [a, b]) => sum + b - a, 0);

export const sameCuts = (a: Range[], b: Range[]) =>
  a.length === b.length && a.every((r, i) => Math.abs(r[0] - b[i][0]) < EPS && Math.abs(r[1] - b[i][1]) < EPS);

export const edgeTime = (kept: Range[], edge: Edge) => kept[edge.i]?.[edge.side === 'start' ? 0 : 1];

export function edgeName(kept: Range[], { i, side }: Edge): string {
  const many = kept.length > 2;
  if (side === 'start') return i === 0 ? 'Starts at' : many ? `Gap ${i} to` : 'Gap to';
  return i === kept.length - 1 ? 'Ends at' : many ? `Gap ${i + 1} from` : 'Gap from';
}

/** The gap beside an edge, as a range. Zero long when there is none. */
export function gapBeside(kept: Range[], { i, side }: Edge, duration: number): Range {
  return side === 'start'
    ? [i > 0 ? kept[i - 1][1] : 0, kept[i][0]]
    : [kept[i][1], i < kept.length - 1 ? kept[i + 1][0] : duration];
}

export interface Moved {
  cuts: Range[];
  /** Where the edge ended up. */
  t: number;
  /** The same edge in the new cuts. Null once its gap has closed between two pieces. */
  edge: Edge | null;
  /** When it closed, the piece the two became. */
  merged: number | null;
}

/** Puts one edge at `t`, as near as the rules allow. */
export function moveEdge(cuts: Range[], duration: number, edge: Edge, t: number): Moved {
  const kept = keptOf(cuts, duration).map((r): Range => [r[0], r[1]]);
  const piece = kept[edge.i];
  if (!piece) return { cuts, t, edge: null, merged: null };
  const { i, side } = edge;
  let x: number;
  let closes = false;
  if (side === 'start') {
    const lo = i > 0 ? kept[i - 1][1] : 0;
    x = clamp(t, lo, Math.max(lo, piece[1] - MIN_KEEP));
    if (x - lo < MIN_GAP - EPS) x = lo;
    closes = x === lo && i > 0;
    piece[0] = round(x);
  } else {
    const hi = i < kept.length - 1 ? kept[i + 1][0] : duration;
    x = clamp(t, Math.min(hi, piece[0] + MIN_KEEP), hi);
    if (hi - x < MIN_GAP - EPS) x = hi;
    closes = x === hi && i < kept.length - 1;
    piece[1] = x === duration ? duration : round(x);
  }
  let merged: number | null = null;
  if (closes) {
    merged = side === 'start' ? i - 1 : i;
    kept.splice(merged, 2, [kept[merged][0], kept[merged + 1][1]]);
  }
  return { cuts: complement(kept, duration), t: x, edge: closes ? null : edge, merged };
}

/** A small step, from a button or an arrow key. Opening a gap starts at the smallest one. */
export function nudgeEdge(cuts: Range[], duration: number, edge: Edge, by: number): Moved {
  const kept = keptOf(cuts, duration);
  const [a, b] = gapBeside(kept, edge, duration);
  let t = edgeTime(kept, edge) + by;
  if (edge.side === 'start' && by > 0 && t - a < MIN_GAP) t = a + MIN_GAP;
  if (edge.side === 'end' && by < 0 && b - t < MIN_GAP) t = b - MIN_GAP;
  return moveEdge(cuts, duration, edge, t);
}

/**
 * Where "Take out a part" would open a gap, or null when there is no room.
 * `side` is how much should stay beside it, so the pieces can be seen and held.
 */
export function newGap(cuts: Range[], duration: number, at: number, side = MIN_KEEP): Range | null {
  const kept = keptOf(cuts, duration);
  const wanted = clamp(duration / 10, 1, 5);
  const inside = kept.find(([a, b]) => at >= a && at <= b);
  const longest = [...kept].sort((x, y) => y[1] - y[0] - (x[1] - x[0]));
  // Leave that much on both sides if it can, else the least a piece may be.
  for (const margin of [clamp(side, MIN_KEEP, 5), MIN_KEEP]) {
    for (const piece of inside ? [inside, ...longest] : longest) {
      const [a, b] = piece;
      const w = Math.min(wanted, b - a - 2 * margin);
      if (w < MIN_GAP - EPS) continue;
      const from = clamp(piece === inside ? at : (a + b - w) / 2, a + margin, b - margin - w);
      return [round(from), round(from + w)];
    }
  }
  return null;
}

/** Cuts a range out of a piece that stays. */
export const addCut = (cuts: Range[], gap: Range): Range[] => [...cuts, gap].sort((a, b) => a[0] - b[0]);

/** Puts back the gap that starts at `from`. */
export const removeCut = (cuts: Range[], from: number): Range[] => cuts.filter((c) => Math.abs(c[0] - from) > 0.001);

/* ---------- The zoom window: the part of the video the strip shows ---------- */

export const canZoom = (duration: number) => duration >= ZOOM_FROM;
export const minSpan = (duration: number) => (canZoom(duration) ? CLOSEST : duration);
export const isZoomed = ([from, to]: Range, duration: number) => to - from < duration - 0.001;

/** A window of `span` seconds starting near `from`, kept inside the video. */
export function windowAt(from: number, span: number, duration: number): Range {
  const s = clamp(span, minSpan(duration), duration);
  const a = clamp(from, 0, duration - s);
  return [a, a + s];
}

/** A new span with `anchor` staying at the same spot across the strip. */
export function zoomAt(view: Range, span: number, anchor: number, duration: number): Range {
  const s = clamp(span, minSpan(duration), duration);
  const share = clamp((anchor - view[0]) / (view[1] - view[0]), 0, 1);
  return windowAt(anchor - share * s, s, duration);
}

/** Zooms onto a gap or piece, so that it takes up about a third of the strip. */
export const zoomTo = ([a, b]: Range, duration: number): Range => {
  const span = clamp((b - a) * 3, minSpan(duration), duration);
  return windowAt((a + b - span) / 2, span, duration);
};

/** Moves the window, only if needed, so that `t` is comfortably inside it. */
export function reveal(view: Range, t: number, duration: number): Range {
  const span = view[1] - view[0];
  const pad = span * 0.08;
  const lowOk = t >= view[0] + (view[0] > 0 ? pad : 0);
  const highOk = t <= view[1] - (view[1] < duration - 0.001 ? pad : 0);
  return lowOk && highOk ? view : windowAt(t - span / 2, span, duration);
}
