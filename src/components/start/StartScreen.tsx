import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, History } from 'lucide-react';
import type { MediaSource } from '../../types/editor';
import { triggerBrowserDownload } from '../../utils/ffmpegEngine';
import { joinVideos, makeSmaller, planSmaller, trimVideo, type JobResult, type Range } from '../../utils/jobs';
import {
  loadLastJob,
  type EditorPreset,
  type LastJob,
  type SizeTargetId,
} from '../../utils/lastJob';
import { probeMediaFile } from '../../utils/mediaAnalysis';
import { JobIcon, type JobIconName } from '../JobIcons';
import { LeaveModal } from '../LeaveModal';
import { PWAInstallButton } from '../PWAInstallButton';
import { SlicemarkLogo } from '../SlicemarkLogo';
import { isVideoFile, nameAndLength, NOT_A_VIDEO, useIsPhone, useJob, useThumbnail } from './helpers';
import { JobDone, type MoreJob } from './JobDone';
import { JoinJob, type Clip } from './JoinJob';
import { ErrorBox } from './parts';
import { SmallerJob, targetById } from './SmallerJob';
import { TrimJob } from './TrimJob';

export interface StartScreenProps {
  /** Loads the video in the editor. Resolves to a message for the person if it can't be opened, else null. */
  onOpenEditor: (file: File, preset?: EditorPreset) => Promise<string | null>;
  onGoHome: () => void;
  historyCount: number;
  onOpenHistory: () => void;
}

/** A video being trimmed, with what has been taken out so far. */
interface Trim {
  source: MediaSource;
  cuts: Range[];
  past: Range[][];
}

type View =
  | { name: 'home' }
  | ({ name: 'trim' } & Trim)
  | { name: 'smaller'; source: MediaSource; targetId: SizeTargetId }
  | { name: 'join'; clips: Clip[]; match: boolean }
  | { name: 'done'; result: JobResult; remember?: LastJob; trim?: Trim };

type Tile = 'trim' | 'smaller' | 'cut' | 'quiet' | 'vertical' | 'join' | 'gif' | 'sound' | 'last';

/** What to do with the videos once the picker closes. */
type Intent = Tile | 'editor' | 'add';

const TILES: { tile: Exclude<Tile, 'last'>; title: string; phoneTitle?: string; line: string }[] = [
  { tile: 'trim', title: 'Trim it', line: 'Take out the bits you don’t want' },
  { tile: 'smaller', title: 'Make it smaller', line: 'To fit WhatsApp or email' },
  { tile: 'cut', title: 'Cut it into clips', line: 'Every 30 seconds, or your way' },
  { tile: 'quiet', title: 'Remove the quiet parts', phoneTitle: 'Remove quiet parts', line: 'Long pauses, gone' },
  { tile: 'vertical', title: 'Make it vertical', line: 'For Reels, TikTok and Shorts' },
  { tile: 'join', title: 'Join videos', line: 'Many clips, one video' },
  { tile: 'gif', title: 'Make a GIF', line: 'A few seconds, on repeat' },
  { tile: 'sound', title: 'Keep just the sound', line: 'Saves an MP3' },
];

const messageOf = (err: unknown) =>
  (err as { message?: string })?.message || 'Could not open this video. Try another file.';

const urlsOf = (view: View, held: MediaSource | null): string[] => [
  ...(held ? [held.url] : []),
  ...(view.name === 'smaller' || view.name === 'trim' ? [view.source.url] : []),
  ...(view.name === 'join' ? view.clips.map((c) => c.source.url) : []),
  ...(view.name === 'done' ? [view.result.url] : []),
  // Kept for “Change the cuts”.
  ...(view.name === 'done' && view.trim ? [view.trim.source.url] : []),
];

let clipId = 0;
const toClips = (sources: MediaSource[]): Clip[] => sources.map((source) => ({ id: ++clipId, source }));

export const StartScreen: React.FC<StartScreenProps> = ({
  onOpenEditor,
  onGoHome,
  historyCount,
  onOpenHistory,
}) => {
  const [view, setView] = useState<View>({ name: 'home' });
  /** A video dropped on the first screen, waiting for a job. */
  const [held, setHeld] = useState<MediaSource | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [spoken, setSpoken] = useState('');
  /** Where to go once the person agrees to lose their cuts. */
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  // The trim screen keeps its own state, so dragging doesn't re-render all of this.
  const trim = useRef<{ cuts: Range[]; past: Range[][] }>({ cuts: [], past: [] });
  const onTrimChange = useCallback((cuts: Range[], past: Range[][]) => {
    trim.current = { cuts, past };
  }, []);
  const job = useJob();
  const phone = useIsPhone();
  const heldThumb = useThumbnail(held?.url, 240);

  const input = useRef<HTMLInputElement>(null);
  const intent = useRef<{ what: Intent; last: LastJob | null }>({ what: 'editor', last: null });
  const busyRef = useRef(false);
  const alive = useRef(true);
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const shownView = useRef<View['name']>('home');

  const lastJob = useMemo(() => (view.name === 'home' ? loadLastJob() : null), [view.name]);

  // Free each video's object URL once nothing on screen uses it.
  const usedUrls = useRef<string[]>([]);
  useEffect(() => {
    const now = urlsOf(view, held);
    for (const url of usedUrls.current) if (!now.includes(url)) URL.revokeObjectURL(url);
    usedUrls.current = now;
  }, [view, held]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      for (const url of usedUrls.current) URL.revokeObjectURL(url);
    };
  }, []);

  // Not on the first load, only when the screen changes.
  useEffect(() => {
    if (shownView.current === view.name) return;
    shownView.current = view.name;
    root.current?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [view.name]);

  /** Shows the light busy state and ignores other taps until the work is over. */
  const whileBusy = async (work: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await work();
    } catch (err) {
      if (alive.current) setNotice(messageOf(err));
    } finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  };

  const openEditor = async (file: File, preset?: EditorPreset) => {
    const message = await onOpenEditor(file, preset);
    if (message && alive.current) setNotice(message);
  };

  /** Reads what it can. A file that fails is reported and left out. */
  const probeAll = async (files: File[]) => {
    const sources: MediaSource[] = [];
    let problem: string | null = null;
    for (const file of files) {
      try {
        sources.push(await probeMediaFile(file));
      } catch (err) {
        problem = messageOf(err);
      }
    }
    if (!alive.current) {
      for (const s of sources) URL.revokeObjectURL(s.url);
      return [];
    }
    if (problem) setNotice(problem);
    return sources;
  };

  const finish = (result: JobResult, extra: { remember?: LastJob; trim?: Trim }) => {
    triggerBrowserDownload(result.url, result.filename);
    setHeld(null);
    setNotice(null);
    setView({ name: 'done', result, ...extra });
  };

  const openTrim = ({ source, cuts, past }: Trim) => {
    job.reset();
    trim.current = { cuts, past };
    setView({ name: 'trim', source, cuts, past });
  };

  const startTrim = (source: MediaSource, keep: Range[]) => {
    job.start(
      (options) => trimVideo(source, keep, options),
      (result) => finish(result, { trim: { source, ...trim.current } })
    );
  };

  /** Runs `go`, asking first if it would throw away cuts. */
  const leave = (go: () => void) => {
    if (view.name === 'trim' && trim.current.cuts.length) setLeaving(() => go);
    else go();
  };

  const startSmaller = (source: MediaSource, targetId: SizeTargetId) => {
    const target = targetById(targetId);
    job.start(
      (options) => makeSmaller(source, target.mb, options),
      (result) =>
        finish(result, { remember: { v: 1, kind: 'smaller', label: `Small enough for ${target.label}`, targetId } })
    );
  };

  const startJoin = (clips: Clip[], match: boolean) => {
    job.start(
      (options) => joinVideos(clips.map((c) => c.source), { ...options, match }),
      (result) =>
        finish(result, {
          remember: {
            v: 1,
            kind: 'join',
            label: match ? 'Joined, same size and loudness' : 'Joined, as they are',
            match,
          },
        })
    );
  };

  /** Carries out a tile (or the editor link) on videos that have passed the file check. */
  const use = (what: Intent, last: LastJob | null, files: File[], ready: MediaSource | null) =>
    whileBusy(async () => {
      const file = files[0];
      if (what === 'last' && last?.kind === 'editor') return openEditor(file, last);
      if (what === 'editor') return openEditor(file);
      if (what === 'cut' || what === 'quiet' || what === 'vertical' || what === 'gif' || what === 'sound') {
        return openEditor(file, what);
      }

      const sources = ready ? [ready] : await probeAll(what === 'smaller' || what === 'trim' ? [file] : files);
      if (!sources.length || !alive.current) return;

      if (what === 'add') {
        const added = toClips(sources);
        setView((v) => (v.name === 'join' ? { ...v, clips: [...v.clips, ...added] } : v));
        job.reset();
      } else if (what === 'trim') {
        openTrim({ source: sources[0], cuts: [], past: [] });
      } else if (what === 'join' || (what === 'last' && last?.kind === 'join')) {
        job.reset();
        setView({ name: 'join', clips: toClips(sources), match: last?.kind === 'join' ? last.match : true });
      } else {
        const source = sources[0];
        const targetId = last?.kind === 'smaller' ? last.targetId : 'whatsapp';
        job.reset();
        setView({ name: 'smaller', source, targetId });
        const { verdict } = planSmaller(source, targetById(targetId).mb);
        if (last?.kind === 'smaller' && (verdict === 'sharp' || verdict === 'softer')) {
          startSmaller(source, targetId);
        }
      }
    });

  /** Opens the file picker. It has to happen inside the click. */
  const pick = (what: Intent, last: LastJob | null = null) => {
    const el = input.current;
    if (!el || busyRef.current) return;
    intent.current = { what, last };
    el.multiple = what === 'join' || what === 'add' || last?.kind === 'join';
    el.value = '';
    el.click();
  };

  const choose = (what: Tile | 'editor') => {
    const last = what === 'last' ? lastJob : null;
    const what2: Intent = what === 'last' && !last ? 'editor' : what;
    if (held) void use(what2, last, [held.file], held);
    else pick(what2, last);
  };

  const takeFiles = (all: File[]) => {
    const videos = all.filter(isVideoFile);
    if (!videos.length) {
      if (all.length) setNotice(NOT_A_VIDEO);
      return [];
    }
    setNotice(videos.length < all.length ? NOT_A_VIDEO : null);
    return videos;
  };

  const onPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const all = Array.from(e.target.files ?? []);
    e.target.value = '';
    const videos = takeFiles(all);
    const { what, last } = intent.current;
    if (videos.length) void use(what, last, videos, null);
  };

  const onDropped = (all: File[]) => {
    if (busyRef.current || job.running) return;
    if (view.name !== 'home' && view.name !== 'join') return;
    const videos = takeFiles(all);
    if (!videos.length) return;
    if (view.name === 'join') void use('add', null, videos, null);
    else if (videos.length > 1) void use('join', null, videos, null);
    else {
      void whileBusy(async () => {
        const [source] = await probeAll(videos);
        if (source) setHeld(source);
      });
    }
  };

  // Files can be dropped anywhere in the window.
  const dropHandler = useRef(onDropped);
  dropHandler.current = onDropped;
  useEffect(() => {
    let depth = 0;
    let inner = false; // a drag that began on this page, like reordering clips
    const hasFiles = (e: DragEvent) => !inner && Boolean(e.dataTransfer?.types.includes('Files'));
    const start = () => (inner = true);
    const end = () => (inner = false);
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      setDragging(true);
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      depth = 0;
      setDragging(false);
      if (!hasFiles(e)) return;
      e.preventDefault();
      dropHandler.current(Array.from(e.dataTransfer?.files ?? []));
    };
    const listeners = { dragstart: start, dragend: end, dragenter: enter, dragover: over, dragleave: leave, drop };
    for (const [type, fn] of Object.entries(listeners)) window.addEventListener(type, fn as EventListener);
    return () => {
      for (const [type, fn] of Object.entries(listeners)) window.removeEventListener(type, fn as EventListener);
    };
  }, []);

  const goBack = () => {
    job.reset();
    setNotice(null);
    if (view.name === 'done') setHeld(null);
    setView({ name: 'home' });
  };

  const more = (what: MoreJob, result: JobResult) =>
    void whileBusy(async () => {
      const blob = await fetch(result.url).then((r) => r.blob());
      const file = new File([blob], result.filename, { type: blob.type || 'video/mp4' });
      if (what !== 'smaller' && what !== 'trim') return openEditor(file, what);
      // These stay here, with the result as a new video of its own.
      const [source] = await probeAll([file]);
      if (!source) return;
      if (what === 'trim') openTrim({ source, cuts: [], past: [] });
      else {
        job.reset();
        setView({ name: 'smaller', source, targetId: 'whatsapp' });
      }
    });

  const home = view.name === 'home';
  const extras = (
    <>
      {historyCount > 0 && (
        <button type="button" className="start-pill" onClick={onOpenHistory}>
          <History aria-hidden="true" />
          History
        </button>
      )}
      <span className="start-pwa">
        <PWAInstallButton />
      </span>
      <button type="button" className="start-pill start-open" onClick={() => choose('editor')}>
        Open the full editor
      </button>
    </>
  );
  const title = dragging ? 'Let go!' : 'What do you need?';

  const tile = (what: Exclude<Tile, 'last'> & JobIconName, name: string, line: string) => (
    <button key={what} type="button" className="start-tile" onClick={() => choose(what)}>
      <span className="start-art">
        <JobIcon name={what} />
      </span>
      <span className="start-tile-text">
        <b>{name}</b>
        {!phone && <span>{line}</span>}
      </span>
    </button>
  );

  return (
    <>
    <div ref={root} className="start" data-view={view.name} data-held={Boolean(home && held)} aria-busy={busy}>
      <input
        ref={input}
        type="file"
        accept="video/*,.mp4,.webm,.mov,.mkv,.m4v"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={onPicked}
      />
      <div className="start-wrap">
        {!(phone && home && held) && (
          <header className="start-header">
            <button
              type="button"
              className="start-logo"
              aria-label="Slicemark home"
              disabled={job.running}
              onClick={() => leave(onGoHome)}
            >
              <SlicemarkLogo />
            </button>
            <div className="start-header-actions">
              {home ? (
                !phone && extras
              ) : (
                <button type="button" className="start-pill" disabled={job.running} onClick={() => leave(goBack)}>
                  <ArrowLeft aria-hidden="true" />
                  {view.name === 'done' ? 'Start over' : phone ? 'Back' : 'Something else'}
                </button>
              )}
            </div>
          </header>
        )}

        {home && (
          <>
            <div className="start-intro">
              {held &&
                (heldThumb ? (
                  <img className="start-held" src={heldThumb} alt="Your video" draggable={false} />
                ) : (
                  <span className="start-held" />
                ))}
              <div>
                <h1 ref={heading} tabIndex={-1} className="start-hero">
                  {title}
                </h1>
                {held ? (
                  <p className="start-held-line">
                    <span>{nameAndLength(held.name, held.duration)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setHeld(null);
                        setNotice(null);
                        heading.current?.focus();
                      }}
                    >
                      Remove
                    </button>
                  </p>
                ) : (
                  <p>Pick one and add your video. It never leaves your device.</p>
                )}
              </div>
            </div>
            {notice && <ErrorBox message={notice} />}
            {lastJob && (
              <button type="button" className="start-last" onClick={() => choose('last')}>
                <JobIcon name="last" />
                <b>Same as last time</b>
                <span>{lastJob.label}</span>
              </button>
            )}
            <nav className="start-tiles" aria-label="What do you need?">
              {TILES.map((t) =>
                tile(t.tile, (phone && t.phoneTitle) || t.title, t.line)
              )}
            </nav>
            {phone && <div className="start-under">{extras}</div>}
          </>
        )}

        {!home && notice && <ErrorBox message={notice} />}

        {view.name === 'smaller' && (
          <SmallerJob
            source={view.source}
            targetId={view.targetId}
            job={job}
            headingRef={heading}
            onTarget={(targetId) => {
              job.reset();
              setView({ ...view, targetId });
            }}
            onStart={() => startSmaller(view.source, view.targetId)}
            onOpenEditor={() => void whileBusy(() => openEditor(view.source.file))}
            onCutShorter={() => openTrim({ source: view.source, cuts: [], past: [] })}
          />
        )}

        {view.name === 'trim' && (
          <TrimJob
            key={view.source.url}
            source={view.source}
            initialCuts={view.cuts}
            initialPast={view.past}
            job={job}
            headingRef={heading}
            onChange={onTrimChange}
            onSave={(keep) => startTrim(view.source, keep)}
            onOpenEditor={() => leave(() => void whileBusy(() => openEditor(view.source.file)))}
          />
        )}

        {view.name === 'join' && (
          <JoinJob
            clips={view.clips}
            match={view.match}
            job={job}
            headingRef={heading}
            announce={setSpoken}
            onClips={(clips) => {
              job.reset();
              if (clips.length) setView({ ...view, clips });
              else goBack();
            }}
            onMatch={(match) => {
              job.reset();
              setView({ ...view, match });
            }}
            onAdd={() => pick('add')}
            onStart={() => startJoin(view.clips, view.match)}
          />
        )}

        {view.name === 'done' && (
          <JobDone
            result={view.result}
            remember={view.remember}
            headingRef={heading}
            trimmed={Boolean(view.trim)}
            onChangeCuts={() => view.trim && openTrim(view.trim)}
            onMore={(what) => more(what, view.result)}
          />
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {spoken}
      </p>
      {busy && (
        <p className="start-busy" role="status">
          Opening your video…
        </p>
      )}
    </div>
    {leaving && (
      <LeaveModal
        onStay={() => setLeaving(null)}
        onLeave={() => {
          setLeaving(null);
          leaving();
        }}
      />
    )}
    </>
  );
};
