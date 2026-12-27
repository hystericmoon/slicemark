/*
 * The strip of "Trim it": frames, the pieces that stay with a grip at both ends,
 * the faded gaps, the playhead, and the slim map that shows while zoomed in.
 * The sums are in trimModel.ts.
 */
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import type { Range } from '../../utils/jobs';
import {
  canZoom,
  type Edge,
  edgeName,
  edgeTime,
  gapBeside,
  isZoomed,
  keptOf,
  minSpan,
  moveEdge,
  reveal,
  sameCuts,
  windowAt,
  zoomTo,
} from './trimModel';

/** `0:08.0`, or `1:02:03.4` for very long videos. */
export function timeLabel(t: number): string {
  const tenths = Math.max(0, Math.round(t * 10));
  const s = Math.floor(tenths / 10);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = `${String(s % 60).padStart(2, '0')}.${tenths % 10}`;
  return h ? `${h}:${String(m).padStart(2, '0')}:${rest}` : `${m}:${rest}`;
}

/** Where the video is. Changes too often to be React state, so things listen to it. */
export function createClock() {
  let now = 0;
  const listeners = new Set<(t: number) => void>();
  return {
    get: () => now,
    set(t: number) {
      now = t;
      listeners.forEach((fn) => fn(t));
    },
    listen(fn: (t: number) => void) {
      listeners.add(fn);
      fn(now);
      return () => void listeners.delete(fn);
    },
  };
}
export type Clock = ReturnType<typeof createClock>;

/* ---------- Small frames for the strip ---------- */

const CACHE_LIMIT = 200;
const frameKey = (t: number) => Math.round(t * 20) / 20;

/** Reads one frame at a time from a video of its own, so playing and dragging never wait. */
function createFrames(url: string, height: number, onFrame: () => void) {
  const video = document.createElement('video');
  video.defaultMuted = true;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  video.tabIndex = -1;
  // Keep it mounted in the DOM so iOS Safari actually decodes and seeks frames.
  Object.assign(video.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    width: '1px',
    height: '1px',
    opacity: '0.001',
    pointerEvents: 'none',
    zIndex: '-1',
  });
  document.body.appendChild(video);

  const cache = new Map<number, HTMLCanvasElement>();
  let queue: number[] = [];
  let reading: number | null = null;
  let ready = false;
  let closed = false;
  let timer = 0;

  const free = (c: HTMLCanvasElement) => {
    // Zeroing releases WebKit's backing store immediately instead of waiting for GC.
    c.width = 0;
    c.height = 0;
  };
  const next = () => {
    if (closed || !ready || reading !== null) return;
    let t = queue.shift();
    while (t !== undefined && cache.has(t)) t = queue.shift();
    if (t === undefined) return;
    reading = t;
    // A seek that never finishes must not stop the queue.
    timer = window.setTimeout(done, 4000);
    try {
      video.currentTime = t;
    } catch {
      done();
    }
  };
  const done = () => {
    window.clearTimeout(timer);
    reading = null;
    if (!closed) timer = window.setTimeout(next, 0);
  };
  const markReady = () => {
    if (ready) return;
    ready = true;
    next();
  };
  // loadedmetadata & canplay backstop loadeddata, which iOS Safari can skip on unplayed videos.
  video.onloadedmetadata = markReady;
  video.onloadeddata = markReady;
  video.oncanplay = markReady;
  video.onerror = done;
  video.onseeked = () => {
    if (reading === null) return;
    const { videoWidth: w, videoHeight: h } = video;
    if (w && h && video.readyState >= 2) {
      const scale = Math.min(1, height / h);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
      cache.set(reading, canvas);
      if (cache.size > CACHE_LIMIT) {
        const oldestKey = cache.keys().next().value as number;
        const oldest = cache.get(oldestKey);
        cache.delete(oldestKey);
        if (oldest) free(oldest);
      }
      onFrame();
    }
    done();
  };
  video.src = url;
  video.load();

  return {
    /** Replaces what is waiting, so the newest window is read first. */
    want(times: number[]) {
      queue = times.map(frameKey).filter((t) => !cache.has(t));
      next();
    },
    nearest(t: number): HTMLCanvasElement | null {
      let best: HTMLCanvasElement | null = null;
      let distance = Infinity;
      for (const [key, frame] of cache) {
        const d = Math.abs(key - t);
        if (d < distance) {
          distance = d;
          best = frame;
        }
      }
      return best;
    },
    close() {
      closed = true;
      window.clearTimeout(timer);
      video.onloadedmetadata = video.onloadeddata = video.oncanplay = video.onerror = video.onseeked = null;
      video.removeAttribute('src');
      video.load();
      video.remove();
      cache.forEach(free);
      cache.clear();
    },
  };
}

interface Layout {
  width: number;
  height: number;
  view: Range;
  duration: number;
  aspect: number;
}

/** The frames on show: where each sits and the moment it stands for. */
function tilesOf({ width, height, view, duration, aspect }: Layout) {
  const tile = Math.min(height * 2, Math.max(40, height * aspect));
  const span = view[1] - view[0];
  const each = (tile / width) * span;
  const tiles: { x: number; w: number; t: number }[] = [];
  if (!width || !(each > 0)) return tiles;
  for (let k = Math.floor(view[0] / each); k * each < view[1] - 1e-6; k++) {
    tiles.push({
      x: ((k * each - view[0]) / span) * width,
      w: tile,
      t: frameKey(Math.max(0, Math.min(duration - 0.05, (k + 0.5) * each))),
    });
  }
  return tiles;
}

/* ---------- The strip ---------- */

interface TrimStripProps {
  url: string;
  duration: number;
  aspect: number;
  cuts: Range[];
  view: Range;
  selected: Edge | null;
  clock: Clock;
  disabled: boolean;
  /** Filled with the width on screen, for the screen's own zooming. */
  widthRef: React.MutableRefObject<number>;
  onView: (view: Range) => void;
  onSelect: (edge: Edge | null) => void;
  onSeek: (t: number) => void;
  /** While an edge is dragged. */
  onEdit: (cuts: Range[]) => void;
  onDragStart: () => void;
  /** After a drag that changed something, with the cuts from before it. */
  onDragEnd: (before: Range[]) => void;
  /** An arrow key on an edge. Gives back the edge that should keep the focus. */
  onStep: (edge: Edge, by: number) => Edge | null;
  onPutBack: (from: number) => void;
}

interface Drag {
  id: number;
  edge: Edge | null;
  startX: number;
  startY: number;
  x: number;
  /** How far the pointer is from the edge it holds, in pixels. */
  offset: number;
  before: Range[];
  cuts: Range[];
  view: Range;
  moved: boolean;
  zoomed: boolean;
  /** Where the pointer last was when the hold timer started. */
  still: number;
  hold: number;
  frame: number;
  last: number;
}

const SLOP = 4;
const HOLD_MS = 500;
/** A gap or piece narrower than this zooms in when tapped. */
const NARROW = 40;
const TARGET = 44;

export const TrimStrip: React.FC<TrimStripProps> = (props) => {
  const { url, duration, aspect, cuts, view, selected, clock, disabled } = props;
  const track = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const frames = useRef<ReturnType<typeof createFrames> | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width, height } = size;
  const drag = useRef<Drag | null>(null);
  const focusNext = useRef<Edge | null>(null);
  const latest = useRef(props);
  latest.current = props;

  const [from, to] = view;
  const span = to - from;
  const kept = keptOf(cuts, duration);
  const X = (t: number) => ((t - from) / span) * width;

  useLayoutEffect(() => {
    const el = track.current!;
    const measure = () => {
      latest.current.widthRef.current = el.clientWidth;
      setSize({ width: el.clientWidth, height: el.clientHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  /* Frames: drawn on one canvas, faded where taken out. */
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const painting = useRef(0);
  const paint = useCallback(() => {
    painting.current = 0;
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    const { width: w, height: h } = sizeRef.current;
    if (!el || !ctx || !w) return;
    const p = latest.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const tiles = tilesOf({ width: w, height: h, view: p.view, duration: p.duration, aspect: p.aspect });
    const draw = (left: number, right: number) => {
      for (const tile of tiles) {
        if (tile.x >= right || tile.x + tile.w <= left) continue;
        const image = frames.current?.nearest(tile.t);
        if (!image) {
          ctx.fillStyle = '#b3bdfa';
          ctx.fillRect(tile.x, 0, tile.w, h);
          continue;
        }
        // Cover the tile without stretching the picture.
        const scale = Math.max(tile.w / image.width, h / image.height);
        const sw = Math.min(image.width, tile.w / scale);
        const sh = Math.min(image.height, h / scale);
        const sx = Math.max(0, (image.width - sw) / 2);
        const sy = Math.max(0, (image.height - sh) / 2);
        ctx.drawImage(image, sx, sy, sw, sh, tile.x, 0, tile.w + 0.5, h);
      }
    };
    draw(0, w);
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(255,255,255,.72)';
    ctx.fillRect(0, 0, w, h);
    const s = p.view[1] - p.view[0];
    for (const [a, b] of keptOf(p.cuts, p.duration)) {
      const left = Math.max(-20, ((a - p.view[0]) / s) * w);
      const right = Math.min(w + 20, ((b - p.view[0]) / s) * w);
      if (right <= 0 || left >= w) continue;
      ctx.save();
      ctx.beginPath();
      const radius = Math.min(14, Math.max(0, right - left) / 2);
      if (ctx.roundRect) ctx.roundRect(left, 0, right - left, h, radius);
      else ctx.rect(left, 0, right - left, h);
      ctx.clip();
      draw(left, right);
      ctx.restore();
    }
  }, []);
  const repaint = useCallback(() => {
    if (!painting.current) painting.current = requestAnimationFrame(paint);
  }, [paint]);
  useLayoutEffect(paint, [paint, cuts, view, size]);

  useEffect(() => {
    if (!height) return;
    frames.current = createFrames(url, height * 2, repaint);
    return () => {
      frames.current?.close();
      frames.current = null;
      cancelAnimationFrame(painting.current);
      painting.current = 0;
    };
  }, [url, height, repaint]);

  // Ask for the frames on show, then a few across the whole video as stand-ins.
  useEffect(() => {
    if (!width) return;
    const wait = window.setTimeout(() => {
      const shown = tilesOf({ width, height, view: [from, to], duration, aspect }).map((t) => t.t);
      const spread = Array.from({ length: 12 }, (_, i) => ((i + 0.5) / 12) * duration);
      frames.current?.want([...shown, ...spread]);
    }, 60);
    return () => window.clearTimeout(wait);
  }, [url, width, height, from, to, duration, aspect]);

  /* The playhead moves without a re-render. */
  useLayoutEffect(
    () =>
      clock.listen((t) => {
        const el = head.current;
        if (!el) return;
        const x = ((t - from) / (to - from)) * width;
        el.style.transform = `translateX(${x}px)`;
        el.hidden = x < -1 || x > width + 1;
      }),
    [clock, from, to, width]
  );

  useLayoutEffect(() => {
    const edge = focusNext.current;
    if (!edge) return;
    focusNext.current = null;
    track.current?.querySelector<HTMLElement>(`[data-edge="${edge.i}-${edge.side}"]`)?.focus({ preventScroll: true });
  });

  /* ---------- Pointer ---------- */

  const timeAt = (clientX: number, window_: Range) => {
    const box = track.current!.getBoundingClientRect();
    const t = window_[0] + ((clientX - box.left) / box.width) * (window_[1] - window_[0]);
    return Math.min(duration, Math.max(0, t));
  };

  /** Puts the held edge under the pointer. */
  const follow = (d: Drag) => {
    const box = track.current!.getBoundingClientRect();
    const t = d.view[0] + ((d.x - d.offset - box.left) / box.width) * (d.view[1] - d.view[0]);
    const moved = moveEdge(d.before, duration, d.edge!, t);
    const p = latest.current;
    if (!sameCuts(moved.cuts, d.cuts)) {
      d.cuts = moved.cuts;
      p.onEdit(moved.cuts);
      p.onSelect(moved.edge);
    }
    p.onSeek(moved.t);
  };

  /** Holding still zooms in, with the edge staying under the finger. */
  const armHold = (d: Drag) => {
    window.clearTimeout(d.hold);
    d.still = d.x;
    d.hold = window.setTimeout(() => {
      const length = d.view[1] - d.view[0];
      if (!canZoom(duration) || length <= minSpan(duration) + 0.01 || !track.current) return;
      const box = track.current.getBoundingClientRect();
      const held = d.view[0] + ((d.x - d.offset - box.left) / box.width) * length;
      const t = d.moved ? moveEdge(d.before, duration, d.edge!, held).t : edgeTime(keptOf(d.before, duration), d.edge!);
      const share = Math.min(1, Math.max(0, (t - d.view[0]) / length));
      const next = Math.max(minSpan(duration), length / 4);
      d.view = windowAt(t - share * next, next, duration);
      d.zoomed = true;
      latest.current.onView(d.view);
    }, HOLD_MS);
  };

  /** Dragging near an end of the strip moves along while zoomed in. */
  const pan = (d: Drag, now: number) => {
    d.frame = requestAnimationFrame((t) => pan(d, t));
    const seconds = Math.min(0.05, (now - d.last) / 1000);
    d.last = now;
    if (!d.moved || !track.current || !isZoomed(d.view, duration)) return;
    const box = track.current.getBoundingClientRect();
    const zone = 28;
    let push = 0;
    if (d.x < box.left + zone && d.x < d.startX - SLOP) push = -Math.min(1, (box.left + zone - d.x) / zone);
    if (d.x > box.right - zone && d.x > d.startX + SLOP) push = Math.min(1, (d.x - box.right + zone) / zone);
    if (!push) return;
    const length = d.view[1] - d.view[0];
    const next = windowAt(d.view[0] + push * length * 0.9 * seconds, length, duration);
    if (next[0] === d.view[0]) return;
    window.clearTimeout(d.hold);
    d.view = next;
    latest.current.onView(next);
    follow(d);
  };

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (disabled || drag.current || e.button !== 0 || target.closest('[data-back]')) return;
    const name = target.closest<HTMLElement>('[data-edge]')?.dataset.edge;
    let edge: Edge | null = null;
    let offset = 0;
    if (name) {
      const [i, side] = name.split('-');
      edge = { i: Number(i), side: side as Edge['side'] };
      const box = track.current!.getBoundingClientRect();
      offset = e.clientX - box.left - X(edgeTime(kept, edge));
    }
    const d: Drag = {
      id: e.pointerId,
      edge,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      offset,
      before: cuts,
      cuts,
      view,
      moved: false,
      zoomed: false,
      still: e.clientX,
      hold: 0,
      frame: 0,
      last: performance.now(),
    };
    drag.current = d;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic or cancelled pointers on Safari can throw; drag still tracks inside the hit area.
    }
    if (!edge) return;
    e.preventDefault();
    props.onDragStart();
    props.onSelect(edge);
    (target.closest('[data-edge]') as HTMLElement).focus({ preventScroll: true });
    props.onSeek(edgeTime(kept, edge));
    armHold(d);
    d.frame = requestAnimationFrame((t) => pan(d, t));
  };

  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    d.x = e.clientX;
    const dx = Math.abs(e.clientX - d.startX);
    if (!d.moved) {
      if (dx <= SLOP) return;
      // An upward or downward swipe is the page scrolling.
      if (!d.edge && Math.abs(e.clientY - d.startY) > dx) return;
      d.moved = true;
      if (!d.edge) props.onDragStart();
    }
    if (!d.edge) return props.onSeek(timeAt(e.clientX, d.view));
    if (Math.abs(d.x - d.still) > 6) armHold(d);
    follow(d);
  };

  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    window.clearTimeout(d.hold);
    cancelAnimationFrame(d.frame);
    if (d.edge && !sameCuts(d.before, d.cuts)) return props.onDragEnd(d.before);
    if (d.moved || d.zoomed || e.type === 'pointercancel') return;
    // A tap.
    if (Math.abs(e.clientY - d.startY) > 10) return;
    const t = timeAt(e.clientX, d.view);
    const length = d.view[1] - d.view[0];
    const all: Range[] = [...kept, ...cuts];
    let segment = all.find(([a, b]) => t >= a && t <= b);
    if (d.edge) {
      const narrow = ([a, b]: Range) => b > a && ((b - a) / length) * width < NARROW;
      segment = [kept[d.edge.i], gapBeside(kept, d.edge, duration)].find(narrow);
    }
    const tiny = segment && ((segment[1] - segment[0]) / length) * width < NARROW;
    if (tiny && canZoom(duration) && length > minSpan(duration) + 0.01) {
      props.onView(zoomTo(segment!, duration));
      if (!d.edge) props.onSeek((segment![0] + segment![1]) / 2);
    } else if (!d.edge) {
      props.onDragStart();
      props.onSeek(t);
    }
  };

  useEffect(
    () => () => {
      window.clearTimeout(drag.current?.hold);
      cancelAnimationFrame(drag.current?.frame ?? 0);
    },
    []
  );

  const key = (e: React.KeyboardEvent, edge: Edge) => {
    const way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (!way || disabled) return;
    e.preventDefault();
    focusNext.current = props.onStep(edge, way * (e.shiftKey ? 1 : 0.1));
  };

  /* ---------- Drawing the pieces, grips and gaps ---------- */

  /** The width of each gap's + button, or 0 when the gap is too narrow for one. */
  const plusAt = (gap: Range) => {
    const left = Math.max(0, X(gap[0]));
    const right = Math.min(width, X(gap[1]));
    return right - left >= TARGET ? (left + right) / 2 : null;
  };

  /** A grip's touch area: inside its piece, and into the gap as far as there is room. */
  const hitArea = (edge: Edge) => {
    const [a, b] = kept[edge.i];
    const gap = gapBeside(kept, edge, duration);
    const gapWidth = ((gap[1] - gap[0]) / span) * width;
    const between = edge.side === 'start' ? edge.i > 0 : edge.i < kept.length - 1;
    const half = Math.max(0, X(b) - X(a)) / 2;
    let outside = 22; // the end of the video: the margin beside the strip
    if (gapWidth > 0) {
      const free = plusAt(gap) !== null ? gapWidth - TARGET : gapWidth;
      outside = Math.max(0, Math.min(between ? free / 2 : free, TARGET));
    }
    const inside = Math.min(half, Math.max(30, TARGET - outside));
    outside = Math.min(outside, Math.max(14, TARGET - inside));
    return { inside, outside };
  };

  return (
    <div className="start-trim-strip" data-disabled={disabled}>
      <div
        className="start-trim-hit"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div ref={track} className="start-trim-track">
          <div className="start-trim-film" aria-hidden="true">
            <canvas ref={canvas} />
            {width > 0 &&
              kept.map(([a, b], i) => {
                const left = Math.max(-20, X(a));
                const right = Math.min(width + 20, X(b));
                if (right < 0 || left > width) return null;
                const w = Math.max(3, right - left);
                return (
                  <div
                    key={i}
                    className="start-trim-piece"
                    style={{ left, width: w, borderRadius: Math.min(14, w / 2) }}
                  >
                    {(['start', 'end'] as const).map((side) => {
                      const t = side === 'start' ? a : b;
                      if (t < from - 1e-6 || t > to + 1e-6) return null;
                      const grip = Math.min(18, w / 2);
                      const on = selected?.i === i && selected.side === side;
                      return (
                        <span key={side} data-side={side} data-on={on} style={{ width: grip }}>
                          {grip >= 10 && <i />}
                        </span>
                      );
                    })}
                  </div>
                );
              })}
          </div>

          {width > 0 &&
            cuts.map(([a, b]) => {
              const x = plusAt([a, b]);
              return (
                x !== null &&
                !disabled && (
                  <button
                    key={`${a}`}
                    type="button"
                    className="start-trim-back"
                    data-back
                    style={{ left: x }}
                    aria-label={`Put back ${timeLabel(a)} to ${timeLabel(b)}`}
                    title="Put it back"
                    onClick={() => props.onPutBack(a)}
                  >
                    <Plus aria-hidden="true" />
                  </button>
                )
              );
            })}

          {width > 0 &&
            kept.map((piece, i) =>
              (['start', 'end'] as const).map((side) => {
                const edge: Edge = { i, side };
                const t = piece[side === 'start' ? 0 : 1];
                const shown = t >= from - 1e-6 && t <= to + 1e-6;
                const { inside, outside } = hitArea(edge);
                const x = shown ? X(t) : t < from ? -200 : width + 200;
                const before = side === 'start' ? outside : inside;
                return (
                  <div
                    key={`${i}-${side}`}
                    className="start-trim-edge"
                    data-edge={`${i}-${side}`}
                    role="slider"
                    tabIndex={disabled ? -1 : 0}
                    aria-label={edgeName(kept, edge)}
                    aria-valuemin={0}
                    aria-valuemax={Math.round(duration * 10) / 10}
                    aria-valuenow={Math.round(t * 10) / 10}
                    aria-valuetext={timeLabel(t)}
                    aria-disabled={disabled}
                    style={{ left: x - before, width: inside + outside, pointerEvents: shown ? undefined : 'none' }}
                    onFocus={() => {
                      if (drag.current) return;
                      props.onSelect(edge);
                      props.onSeek(t);
                      props.onView(reveal(view, t, duration));
                    }}
                    onKeyDown={(e) => key(e, edge)}
                  />
                );
              })
            )}

          <div ref={head} className="start-trim-head" aria-hidden="true" />
        </div>
      </div>

      {canZoom(duration) && (
        <div className="start-trim-mapslot">
          {isZoomed(view, duration) && (
            <TrimMap duration={duration} cuts={cuts} view={view} disabled={disabled} onView={props.onView} />
          )}
        </div>
      )}
    </div>
  );
};

/** The whole video, with the cuts and the part on show. Drag to move along. */
const TrimMap: React.FC<{
  duration: number;
  cuts: Range[];
  view: Range;
  disabled: boolean;
  onView: (view: Range) => void;
}> = ({ duration, cuts, view, disabled, onView }) => {
  const grab = useRef<number | null>(null);
  const [from, to] = view;
  const span = to - from;
  const pc = (t: number) => `${(t / duration) * 100}%`;
  const at = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return ((e.clientX - box.left) / box.width) * duration;
  };
  return (
    <div
      className="start-trim-map"
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Part of the video on show"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration - span)}
      aria-valuenow={Math.round(from)}
      aria-valuetext={`${timeLabel(from)} to ${timeLabel(to)}`}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0) return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore invalid pointer IDs from synthetic touches.
        }
        const t = at(e);
        // Pressing outside the window brings it there first.
        grab.current = t >= from && t <= to ? t - from : span / 2;
        onView(windowAt(t - grab.current, span, duration));
      }}
      onPointerMove={(e) => grab.current !== null && onView(windowAt(at(e) - grab.current, span, duration))}
      onPointerUp={() => (grab.current = null)}
      onPointerCancel={() => (grab.current = null)}
      onKeyDown={(e) => {
        const way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
        if (!way || disabled) return;
        e.preventDefault();
        onView(windowAt(from + way * span * 0.25, span, duration));
      }}
    >
      <span className="start-trim-map-bar" aria-hidden="true">
        {keptOf(cuts, duration).map(([a, b]) => (
          <span key={a} style={{ left: pc(a), width: pc(b - a) }} />
        ))}
      </span>
      <span className="start-trim-map-window" aria-hidden="true" style={{ left: pc(from), width: pc(span) }} />
    </div>
  );
};
