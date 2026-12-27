import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Pause, Play, Plus, Scissors, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import type { MediaSource } from '../../types/editor';
import type { Range } from '../../utils/jobs';
import { formatLength, type Job } from './helpers';
import { ErrorBox, useFocusAfterJob, Working } from './parts';
import { createClock, timeLabel, TrimStrip } from './TrimStrip';
import {
  addCut,
  canZoom,
  type Edge,
  edgeName,
  edgeTime,
  gapBeside,
  isZoomed,
  keptOf,
  lengthOf,
  minSpan,
  newGap,
  nudgeEdge,
  removeCut,
  reveal,
  sameCuts,
  windowAt,
  zoomAt,
} from './trimModel';

/** A new gap narrower than this on screen is zoomed in on. */
const GRABBABLE = 90;

interface TrimJobProps {
  source: MediaSource;
  /** What to start with: nothing, or what was there before saving. */
  initialCuts: Range[];
  initialPast: Range[][];
  job: Job;
  headingRef: React.Ref<HTMLHeadingElement>;
  onChange: (cuts: Range[], past: Range[][]) => void;
  onSave: (keep: Range[]) => void;
  onOpenEditor: () => void;
}

/** “23.2 s” under a minute, “9:57” from there on. */
const lengthLabel = (seconds: number) =>
  seconds < 59.95 ? `${Math.round(seconds * 10) / 10} s` : formatLength(seconds);

export const TrimJob: React.FC<TrimJobProps> = (props) => {
  const { source, headingRef, onOpenEditor } = props;
  if (Number.isFinite(source.duration) && source.duration > 0) return <Trimmer {...props} />;
  return (
    <div className="start-card start-trim on-white">
      <h1 ref={headingRef} tabIndex={-1} className="start-title">
        What stays?
      </h1>
      <ErrorBox message="We can’t read how long this video is, so it can’t be trimmed here.">
        <button type="button" className="start-btn start-btn-main" onClick={onOpenEditor}>
          Open it in the editor
        </button>
      </ErrorBox>
    </div>
  );
};

const Trimmer: React.FC<TrimJobProps> = ({
  source,
  initialCuts,
  initialPast,
  job,
  headingRef,
  onChange,
  onSave,
  onOpenEditor,
}) => {
  const duration = source.duration;
  const [cuts, setCuts] = useState<Range[]>(initialCuts);
  const [past, setPast] = useState<Range[][]>(initialPast);
  const [view, setView] = useState<Range>([0, duration]);
  const [selected, setSelected] = useState<Edge | null>(null);
  const [playing, setPlaying] = useState(false);
  const [spoken, setSpoken] = useState('');
  const [clock] = useState(createClock);
  const video = useRef<HTMLVideoElement>(null);
  const now = useRef<HTMLElement>(null);
  const takeOut = useRef<HTMLButtonElement>(null);
  const stripWidth = useRef(0);
  const wanted = useRef<number | null>(null);
  const main = useFocusAfterJob(job);

  const kept = keptOf(cuts, duration);
  const edge = selected && kept[selected.i] ? selected : null;
  const span = view[1] - view[0];
  const nothing = cuts.length === 0;

  const latest = useRef({ cuts, view });
  latest.current = { cuts, view };

  useEffect(() => onChange(cuts, past), [cuts, past, onChange]);

  /* ---------- The video ---------- */

  /** Shows a moment. While the video is still busy with the last one, only the newest waits. */
  const seek = (t: number) => {
    clock.set(t);
    const el = video.current;
    if (!el) return;
    if (el.readyState < 1 || el.seeking) wanted.current = t;
    else {
      wanted.current = null;
      el.currentTime = t;
    }
  };
  const seeked = () => {
    const t = wanted.current;
    wanted.current = null;
    if (t !== null && video.current) video.current.currentTime = t;
  };

  const pause = () => video.current?.pause();

  const toggle = () => {
    const el = video.current;
    if (!el || job.running) return;
    if (!el.paused) return el.pause();
    const parts = keptOf(latest.current.cuts, duration);
    const t = clock.get();
    // From the very end, start over. From a part that was taken out, start at what follows.
    const over = t >= parts[parts.length - 1][1] - 0.1;
    const next = over ? parts[0] : parts.find(([, b]) => t < b - 0.03)!;
    wanted.current = null;
    el.currentTime = over ? next[0] : Math.max(t, next[0]);
    void el.play().catch(() => undefined);
  };

  // While playing: skip what was taken out, and keep the playhead in sight.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const el = video.current;
      if (!el || el.seeking) return;
      let t = el.currentTime;
      const cut = latest.current.cuts.find(([a, b]) => t >= a - 0.02 && t < b - 0.03);
      if (cut) {
        const atEnd = cut[1] >= duration - 0.05;
        t = atEnd ? cut[0] : cut[1];
        if (atEnd) el.pause();
        el.currentTime = t;
      }
      clock.set(t);
      const [from, to] = latest.current.view;
      const length = to - from;
      if (length < duration - 0.001 && (t < from || (t > to - length * 0.08 && to < duration - 0.001))) {
        const next = windowAt(t - length * 0.1, length, duration);
        latest.current.view = next;
        setView(next);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, clock, duration]);

  useLayoutEffect(
    () =>
      clock.listen((t) => {
        if (now.current) now.current.textContent = timeLabel(t);
      }),
    [clock, job.running]
  );

  useEffect(() => {
    if (job.running) pause();
  }, [job.running]);

  /* ---------- Changes ---------- */

  const remember = (before: Range[]) => setPast((p) => [...p.slice(-99), before]);
  const clearError = () => {
    if (job.error) job.reset();
  };

  const change = (next: Range[]) => {
    remember(cuts);
    setCuts(next);
    clearError();
  };

  const step = (which: Edge, by: number, announce = false): Edge | null => {
    const moved = nudgeEdge(cuts, duration, which, by);
    if (sameCuts(moved.cuts, cuts)) return which;
    pause();
    change(moved.cuts);
    setSelected(moved.edge);
    // The edge is gone, so arrow keys still being pressed must not move another one.
    if (!moved.edge) {
      setSpoken('Gap closed');
      takeOut.current?.focus({ preventScroll: true });
    } else if (announce) {
      setSpoken(`${edgeName(keptOf(moved.cuts, duration), moved.edge)} ${timeLabel(moved.t)}`);
    }
    seek(moved.t);
    setView((v) => reveal(v, moved.t, duration));
    return moved.edge;
  };

  const take = () => {
    // About a grip and a half of video on each side of the new gap.
    const gap = newGap(cuts, duration, clock.get(), (36 / (stripWidth.current || 360)) * span);
    if (!gap) return;
    const [a, b] = gap;
    const next = addCut(cuts, gap);
    pause();
    change(next);
    setSelected({ i: keptOf(next, duration).findIndex(([from]) => Math.abs(from - b) < 0.001), side: 'start' });
    seek(b);
    const width = stripWidth.current;
    if (canZoom(duration) && ((b - a) / span) * width < GRABBABLE) {
      const length = Math.max(minSpan(duration), Math.min(span, ((b - a) * width) / GRABBABLE));
      setView(windowAt((a + b - length) / 2, length, duration));
    } else setView((v) => reveal(v, b, duration));
    setSpoken(`Taking out ${timeLabel(a)} to ${timeLabel(b)}`);
  };

  const putBack = (from: number) => {
    pause();
    change(removeCut(cuts, from));
    setSelected(null);
    setSpoken('Put back');
  };

  const undo = () => {
    const before = past[past.length - 1];
    if (!before) return;
    pause();
    setPast(past.slice(0, -1));
    setCuts(before);
    clearError();
    const parts = keptOf(before, duration);
    if (edge && parts.length === kept.length) {
      const t = edgeTime(parts, edge);
      seek(t);
      setView((v) => reveal(v, t, duration));
    } else setSelected(null);
    setSpoken('Undone');
  };

  const zoom = (factor: number) => {
    const inside = (t: number | undefined) => t !== undefined && t >= view[0] && t <= view[1];
    const held = edge ? edgeTime(kept, edge) : undefined;
    const anchor = inside(held) ? held! : inside(clock.get()) ? clock.get() : view[0] + span / 2;
    setView(zoomAt(view, span * factor, anchor, duration));
  };

  // A button that goes away (+, Put it back) must not take the focus with it.
  const before = useRef(cuts);
  useEffect(() => {
    if (before.current.length > cuts.length && document.activeElement === document.body) {
      takeOut.current?.focus({ preventScroll: true });
    }
    before.current = cuts;
  }, [cuts]);

  // Space plays and pauses, unless it already means something to what has focus.
  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as Element).closest?.('button, a, input, select, textarea, [role="dialog"]')) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      if (!e.repeat) toggleRef.current();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  useEffect(() => {
    if (nothing) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [nothing]);

  /* ---------- On screen ---------- */

  const gap = edge ? gapBeside(kept, edge, duration) : null;
  // A gap with no room for its + is put back with a button of its own.
  const narrowGap =
    gap &&
    gap[1] > gap[0] &&
    ((Math.min(gap[1], view[1]) - Math.max(gap[0], view[0])) / span) * stripWidth.current < 44;
  const room = newGap(cuts, duration, 0) !== null;
  const save = () => onSave(kept);

  return (
    <div className="start-card start-trim on-white">
      <div className="start-trim-screen">
        <video
          ref={video}
          src={source.url}
          preload="auto"
          playsInline
          aria-label={source.name}
          onClick={toggle}
          onLoadedMetadata={() => seek(wanted.current ?? (initialCuts.length ? keptOf(initialCuts, duration)[0][0] : 0))}
          onSeeked={seeked}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => !e.currentTarget.paused && clock.set(e.currentTarget.currentTime)}
        />
      </div>

      <div className="start-trim-intro">
        <h1 ref={headingRef} tabIndex={-1} className="start-title">
          What stays?
        </h1>
        <p>Drag the blue edges. Blue stays, faded goes.</p>
      </div>

      <TrimStrip
        url={source.url}
        duration={duration}
        aspect={source.width / source.height || 16 / 9}
        cuts={cuts}
        view={view}
        selected={edge}
        clock={clock}
        disabled={job.running}
        widthRef={stripWidth}
        onView={setView}
        onSelect={setSelected}
        onSeek={seek}
        onEdit={(next) => {
          setCuts(next);
          clearError();
        }}
        onDragStart={pause}
        onDragEnd={(from) => {
          remember(from);
          if (latest.current.cuts.length < from.length) setSpoken('Gap closed');
        }}
        onStep={step}
        onPutBack={putBack}
      />

      {job.running ? (
        <Working job={job} />
      ) : (
        <>
          <div className="start-trim-tools">
            <button
              type="button"
              className="start-trim-play"
              aria-label={playing ? 'Pause' : 'Play without the removed parts'}
              onClick={toggle}
            >
              {playing ? <Pause aria-hidden="true" fill="currentColor" /> : <Play aria-hidden="true" fill="currentColor" />}
            </button>
            <p className="start-trim-time">
              <b ref={now} />
              <span> / {timeLabel(duration)}</span>
            </p>
            <span className="start-trim-space" />
            {canZoom(duration) && (
              <>
                <button
                  type="button"
                  className="start-trim-icon"
                  aria-label="Zoom out"
                  aria-disabled={!isZoomed(view, duration)}
                  onClick={() => zoom(2)}
                >
                  <ZoomOut aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="start-trim-icon"
                  aria-label="Zoom in"
                  aria-disabled={span <= minSpan(duration) + 0.01}
                  onClick={() => zoom(0.5)}
                >
                  <ZoomIn aria-hidden="true" />
                </button>
              </>
            )}
            {edge && (
              <div className="start-trim-nudge" role="group" aria-label={edgeName(kept, edge)}>
                <span>
                  {edgeName(kept, edge)} {timeLabel(edgeTime(kept, edge))}
                </span>
                <button type="button" aria-label="A bit earlier" onClick={() => step(edge, -0.1, true)}>
                  −
                </button>
                <button type="button" aria-label="A bit later" onClick={() => step(edge, 0.1, true)}>
                  +
                </button>
              </div>
            )}
            {narrowGap && (
              <button type="button" className="start-trim-btn start-trim-fill" onClick={() => putBack(gap![0])}>
                <Plus aria-hidden="true" />
                Put it back
              </button>
            )}
            <button
              ref={takeOut}
              type="button"
              className="start-trim-btn start-trim-take"
              aria-disabled={!room}
              onClick={take}
            >
              <Scissors aria-hidden="true" />
              Take out a part
            </button>
            <button
              type="button"
              className="start-trim-btn start-trim-undo"
              aria-label="Undo"
              aria-disabled={!past.length}
              onClick={undo}
            >
              <Undo2 aria-hidden="true" />
            </button>
          </div>

          <div className="start-trim-end">
            {job.error && (
              <ErrorBox message={job.error}>
                <button ref={main} type="button" className="start-btn start-btn-main" onClick={save}>
                  Try again
                </button>
              </ErrorBox>
            )}
            <div className="start-trim-sum">
              <p>
                {nothing ? (
                  'Nothing taken out yet'
                ) : (
                  <>
                    Now <b>{lengthLabel(lengthOf(kept))}</b>, was {lengthLabel(duration)}
                  </>
                )}
              </p>
              {Math.min(source.width, source.height) > 1080 && <p className="start-note">Saved in 1080p</p>}
            </div>
            <button type="button" className="start-link" onClick={onOpenEditor}>
              Change more in the editor
            </button>
            {!job.error && (
              <button ref={main} type="button" className="start-btn start-btn-main" disabled={nothing} onClick={save}>
                Save it
              </button>
            )}
          </div>
        </>
      )}

      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
    </div>
  );
};
