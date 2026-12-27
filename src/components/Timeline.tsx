import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, MoreHorizontal, Redo2, Scissors, Trash2, Undo2, Volume2, VolumeX, ZoomIn } from 'lucide-react';
import {
  AudioSettings,
  AutoTrimMode,
  ClipSegment,
  FilmstripFrame,
  ManualCutMode,
  MediaSource,
  ThemeMode,
} from '../types/editor';
import { clamp, formatTimecode } from '../utils/timecode';
import { Menu } from './Menu';
import { clipName, plainLength, plainTime } from '../utils/plain';

interface TimelineProps {
  source: MediaSource;
  theme: ThemeMode;
  filmstrip: FilmstripFrame[];
  audioPeaks: number[];
  isAnalyzing: boolean;
  segments: ClipSegment[];
  activeSegmentId: string | null;
  mode: AutoTrimMode;
  manualCutMode: ManualCutMode;
  intervalSeconds: number;
  currentTime: number;
  audio: AudioSettings;
  onSeek: (time: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSelectSegment: (id: string) => void;
  onSegmentDragChange: (id: string, startTime: number, endTime: number) => void;
  onSegmentDragEnd: () => void;
  /** Source file name, cleaned and without its extension. */
  sourceBase: string;
  onToggleClipSelected: (id: string) => void;
  onDeleteSegment: (id: string) => void;
  onExportSingleClip: (segment: ClipSegment) => void;
  isExporting: boolean;
  isPlaying: boolean;
  loopActiveClip: boolean;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onToggleLoop: () => void;
  onStepFrame: (deltaFrames: number) => void;
  onJumpSeconds: (deltaSec: number) => void;
  onSplitAtPlayhead: () => void;
  onMarkIn: () => void;
  onMarkOut: () => void;
  onSnapshotFrame: () => void;
}

type DragInteraction =
  | { kind: 'scrub' }
  | {
      kind: 'handle-left' | 'handle-right' | 'window-move';
      segmentId: string;
      originX: number;
      origStart: number;
      origEnd: number;
    };

export const Timeline: React.FC<TimelineProps> = ({
  source,
  theme,
  filmstrip,
  audioPeaks,
  isAnalyzing,
  segments,
  activeSegmentId,
  mode,
  manualCutMode,
  intervalSeconds,
  currentTime,
  audio,
  onSeek,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSelectSegment,
  onSegmentDragChange,
  onSegmentDragEnd,
  sourceBase,
  onToggleClipSelected,
  onDeleteSegment,
  onExportSingleClip,
  isExporting,
  isPlaying,
  loopActiveClip,
  onTogglePlay,
  onToggleMute,
  onToggleLoop,
  onStepFrame,
  onJumpSeconds,
  onSplitAtPlayhead,
  onMarkIn,
  onMarkOut,
  onSnapshotFrame,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [zoom, setZoom] = useState(1);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [containerWidth, setContainerWidth] = useState(800);
  const [dragState, setDragState] = useState<DragInteraction | null>(null);

  const liveRef = useRef({
    currentTime,
    onSeek,
    onSegmentDragChange,
    onSegmentDragEnd,
  });
  liveRef.current = {
    currentTime,
    onSeek,
    onSegmentDragChange,
    onSegmentDragEnd,
  };

  // Measure scroll viewport width cleanly
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const update = () => setContainerWidth(Math.max(320, el.clientWidth - 24));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const trackWidth = Math.max(containerWidth, Math.round(containerWidth * zoom));
  const duration = Math.max(0.5, source.duration);
  const pxPerSec = trackWidth / duration;

  const timeToPx = (t: number) => (clamp(t, 0, duration) / duration) * trackWidth;

  const clientXToTime = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const x = clamp(clientX - rect.left, 0, rect.width);
    return (x / Math.max(1, rect.width)) * duration;
  };

  // Compute crisp ruler tick spacing based on pixels per second
  const rulerTicks = useMemo(() => {
    const candidates = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];
    const minPxSpacing = 68;
    const majorStep =
      candidates.find((step) => step * pxPerSec >= minPxSpacing) ?? 300;
    const ticks: Array<{ time: number; major: boolean }> = [];
    const minorStep = majorStep >= 10 ? majorStep / 5 : majorStep / 2;

    for (let t = 0; t <= duration + 0.001; t += minorStep) {
      const rounded = Number(t.toFixed(2));
      const isMajor = Math.abs(rounded % majorStep) < 0.02 || Math.abs(majorStep - (rounded % majorStep)) < 0.02;
      ticks.push({ time: rounded, major: isMajor });
    }
    return ticks;
  }, [duration, pxPerSec]);

  // Draw crisp high-DPI waveform canvas with active fade envelope overlays
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const height = 52;
    canvas.width = Math.max(1, Math.round(trackWidth * dpr));
    canvas.height = Math.round(height * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, trackWidth, height);

    const isDark = theme === 'dark';
    const barColor = audio.muted
      ? isDark
        ? 'rgba(255,255,255,0.14)'
        : 'rgba(0,0,0,0.14)'
      : isDark
        ? '#6d74a8'
        : '#9aa3dc';

    const activeBarColor = audio.muted
      ? isDark
        ? 'rgba(255,255,255,0.22)'
        : 'rgba(0,0,0,0.2)'
      : isDark
        ? '#8c9bff'
        : '#2b46ff';

    const midY = height / 2;
    const peaks = audioPeaks.length > 0 ? audioPeaks : new Array(160).fill(0.08);
    const step = Math.max(1, Math.ceil((7 * peaks.length) / trackWidth));
    const barSpacing = (trackWidth / peaks.length) * step;
    const barW = Math.max(4, barSpacing - 3);
    const gainVisual = audio.muted ? 0.2 : clamp(audio.volume, 0.25, 1.45);

    const activeSeg = segments.find((s) => s.id === activeSegmentId);

    for (let i = 0; i < peaks.length; i += step) {
      const ratio = i / peaks.length;
      const x = ratio * trackWidth;
      const t = ratio * duration;
      const isInActive =
        activeSeg && t >= activeSeg.startTime && t <= activeSeg.endTime;

      let amp = Math.max(...peaks.slice(i, i + step)) * gainVisual;

      // Visualize fade-in and fade-out ramps on active clip waveform
      if (isInActive && activeSeg && !audio.muted) {
        const elapsed = t - activeSeg.startTime;
        const remaining = activeSeg.endTime - t;
        if (audio.fadeIn > 0.05 && elapsed < audio.fadeIn) {
          amp *= clamp(elapsed / audio.fadeIn, 0.08, 1);
        }
        if (audio.fadeOut > 0.05 && remaining < audio.fadeOut) {
          amp *= clamp(remaining / audio.fadeOut, 0.08, 1);
        }
      }

      const barH = Math.max(4, Math.min(height - 12, amp * (height - 12)));
      ctx.fillStyle = isInActive ? activeBarColor : barColor;
      ctx.beginPath();
      ctx.roundRect(x, midY - barH / 2, barW, barH, 2);
      ctx.fill();
    }

  }, [audioPeaks, trackWidth, theme, audio, segments, activeSegmentId, duration]);

  // Global pointer handlers for smooth scrubbing & trim handle dragging
  useEffect(() => {
    if (!dragState) return;

    const snapTime = (rawTime: number): number => {
      if (!snapEnabled) return Number(rawTime.toFixed(2));
      const snapThresholdSec = 10 / Math.max(1, pxPerSec);
      const targets: number[] = [0, duration, liveRef.current.currentTime];

      // Snap to interval grid multiples (15s, 30s, 45s, 60s...)
      if (intervalSeconds >= 1) {
        const nearestGrid = Math.round(rawTime / intervalSeconds) * intervalSeconds;
        targets.push(nearestGrid);
      }

      for (const target of targets) {
        if (Math.abs(rawTime - target) <= snapThresholdSec) {
          return Number(clamp(target, 0, duration).toFixed(2));
        }
      }
      return Number(rawTime.toFixed(2));
    };

    const handleMove = (e: PointerEvent) => {
      if (dragState.kind === 'scrub') {
        const t = clientXToTime(e.clientX);
        liveRef.current.onSeek(t);
        return;
      }

      const deltaPx = e.clientX - dragState.originX;
      const deltaSec = deltaPx / Math.max(1, pxPerSec);

      if (dragState.kind === 'window-move') {
        const len = dragState.origEnd - dragState.origStart;
        const rawStart = clamp(dragState.origStart + deltaSec, 0, Math.max(0, duration - len));
        const snappedStart = snapTime(rawStart);
        const finalStart = clamp(snappedStart, 0, Math.max(0, duration - len));
        liveRef.current.onSegmentDragChange(
          dragState.segmentId,
          Number(finalStart.toFixed(2)),
          Number(Math.min(duration, finalStart + len).toFixed(2))
        );
      } else if (dragState.kind === 'handle-left') {
        const rawStart = clamp(dragState.origStart + deltaSec, 0, dragState.origEnd - 0.5);
        const nextStart = clamp(snapTime(rawStart), 0, dragState.origEnd - 0.5);
        liveRef.current.onSegmentDragChange(dragState.segmentId, nextStart, dragState.origEnd);
        liveRef.current.onSeek(nextStart);
      } else if (dragState.kind === 'handle-right') {
        const rawEnd = clamp(dragState.origEnd + deltaSec, dragState.origStart + 0.5, duration);
        const nextEnd = clamp(snapTime(rawEnd), dragState.origStart + 0.5, duration);
        liveRef.current.onSegmentDragChange(dragState.segmentId, dragState.origStart, nextEnd);
        liveRef.current.onSeek(nextEnd);
      }
    };

    const handleUp = () => {
      if (dragState.kind !== 'scrub') {
        liveRef.current.onSegmentDragEnd();
      }
      setDragState(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [dragState, pxPerSec, duration, snapEnabled, intervalSeconds]);

  const startScrub = (e: React.PointerEvent) => {
    e.preventDefault();
    const t = clientXToTime(e.clientX);
    onSeek(t);
    setDragState({ kind: 'scrub' });
  };

  return (
    <section
      aria-label="Video timeline"
      className="panel h-[232px] lg:h-[clamp(212px,29vh,300px)] shrink-0 flex flex-col select-none"
    >
      <div className="tbar">
        <div className="order-1 flex items-center">
          <button type="button" onClick={onSplitAtPlayhead} title="Cut here (S)" className="btn">
            <Scissors className="w-4 h-4" strokeWidth={2.5} />
            <span>Cut here</span>
          </button>
        </div>
        <div className="order-5 lg:order-2 flex items-center lg:flex-1">
          <button type="button" onClick={onUndo} disabled={!canUndo} aria-label="Undo" title="Undo" className="ibtn"><Undo2 className="w-[18px] h-[18px]" /></button>
          <button type="button" onClick={onRedo} disabled={!canRedo} aria-label="Redo" title="Redo" className="ibtn"><Redo2 className="w-[18px] h-[18px]" /></button>
          <span className="hint px-2 truncate min-w-0" role="status">{isAnalyzing ? 'Listening for quiet bits' : ''}</span>
        </div>

        <div className="order-2 lg:order-3 flex items-center gap-3 mx-auto lg:mx-0">
          <button type="button" onClick={onTogglePlay} title="Play or pause (Space)" aria-label={isPlaying ? 'Pause' : 'Play'} className="play">
            <svg viewBox="0 0 34 28" className="w-5 h-4" aria-hidden="true">
              <path d={isPlaying ? 'M7 1H15V27H7ZM19 1H27V27H19Z' : 'M4 1 34 14 4 27Z'} fill="currentColor" />
            </svg>
          </button>
          <span className="tabular-nums whitespace-nowrap text-[15px] font-bold">
            {plainTime(currentTime)} <span className="font-medium text-secondary">/ {plainTime(source.duration)}</span>
          </span>
        </div>

        <span className="order-4 basis-full h-0 lg:hidden" />

        <label className="order-6 lg:order-4 ml-auto lg:ml-0 lg:flex-1 lg:justify-end flex items-center gap-2 text-secondary" title="Zoom">
          <ZoomIn className="w-4 h-4" aria-hidden="true" />
          <input
            type="range"
            min={1}
            max={8}
            step={0.25}
            value={zoom}
            onChange={(e) => setZoom(parseFloat(e.target.value))}
            aria-label="Zoom the timeline"
            className="w-28 astryx-range"
          />
        </label>
        <div className="order-3 lg:order-5 flex items-center">
          <button type="button" onClick={onToggleMute} title="Mute (M)" aria-label="Mute" aria-pressed={audio.muted} className="ibtn aria-pressed:!bg-[var(--ink)] aria-pressed:!text-[color:var(--on-ink)]">
            {audio.muted ? <VolumeX className="w-[18px] h-[18px]" /> : <Volume2 className="w-[18px] h-[18px]" />}
          </button>
          <Menu
            label="More player tools"
            items={[
              { label: 'Start this clip here', hint: 'I', onSelect: onMarkIn },
              { label: 'End this clip here', hint: 'O', onSelect: onMarkOut },
              { label: 'Back one frame', hint: '\u2190', onSelect: () => onStepFrame(-1) },
              { label: 'Forward one frame', hint: '\u2192', onSelect: () => onStepFrame(1) },
              { label: 'Back one second', hint: 'Shift \u2190', onSelect: () => onJumpSeconds(-1) },
              { label: 'Forward one second', hint: 'Shift \u2192', onSelect: () => onJumpSeconds(1) },
              { label: 'Repeat this clip', hint: 'L', checked: loopActiveClip, onSelect: onToggleLoop },
              { label: 'Snap to neat times', checked: snapEnabled, onSelect: () => setSnapEnabled((v) => !v) },
              { label: 'Show the whole video', disabled: zoom === 1, onSelect: () => setZoom(1) },
              { label: 'Save this frame as a picture', onSelect: onSnapshotFrame },
            ]}
          />
        </div>
      </div>

      {/* Scrollable Timeline Tracks */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-x-auto overflow-y-hidden studio-scroll touch-pan-x mx-2 mb-2 px-2 pb-2 rounded-lg bg-body"
      >
        <div
          ref={trackRef}
          style={{ width: `${trackWidth}px` }}
          className="relative h-full flex flex-col"
        >
          {/* 1. Timecode Ruler */}
          <div
            onPointerDown={startScrub}
            className="h-7 relative cursor-ew-resize shrink-0"
          >
            {rulerTicks.map((tick) => {
              const left = timeToPx(tick.time);
              return (
                <div
                  key={`${tick.time}-${tick.major ? 'M' : 'm'}`}
                  style={{ left: `${left}px` }}
                  className="absolute bottom-0 flex flex-col items-start pointer-events-none"
                >
                  {tick.major && tick.time < duration - 0.5 && (
                    <span className={`text-[13px] font-bold tabular-nums text-secondary mb-1.5 leading-none ${tick.time === 0 ? 'pl-4' : '-translate-x-1/2'}`}>
                      {plainTime(tick.time)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* 2. Composite Media Tracks (Filmstrip + Waveform + Interactive Segments) */}
          <div className="relative flex-1 overflow-hidden flex flex-col">
            {/* Filmstrip Frame Strip */}
            <div
              onPointerDown={startScrub}
              className="flex-1 min-h-[54px] flex items-stretch overflow-hidden bg-[#101012] relative cursor-pointer"
            >
              {filmstrip.length > 0 ? (
                filmstrip.map((frame, i) => (
                  <div
                    key={`${frame.time}-${i}`}
                    className="flex-1 h-full overflow-hidden"
                  >
                    <img
                      src={frame.dataUrl}
                      alt=""
                      draggable={false}
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  </div>
                ))
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[14px] font-bold text-white">
                  Unrolling your video
                </div>
              )}
            </div>

            {/* Audio Waveform Track */}
            <div
              onPointerDown={startScrub}
              className="h-[52px] shrink-0 bg-surface relative cursor-pointer"
            >
              <canvas
                ref={waveformCanvasRef}
                style={{ width: `${trackWidth}px`, height: '52px' }}
                className="block"
              />
            </div>

            {/* Interactive Segment Regions Overlay */}
            <div className="absolute inset-0 pointer-events-none">
              {segments.map((seg, idx) => {
                const leftPx = timeToPx(seg.startTime);
                const widthPx = Math.max(12, timeToPx(seg.endTime) - leftPx);
                const isActive = seg.id === activeSegmentId;
                const isRemoveMode = mode === 'manual' && manualCutMode === 'remove-middle';
                const isFixedWindow = mode === 'fixed-window';

                return (
                  <div
                    key={seg.id}
                    data-on={isActive && !isRemoveMode}
                    data-off={!seg.selected && !isRemoveMode}
                    style={{ left: `${leftPx}px`, width: `${widthPx}px`, '--c': `var(--clip-${idx % 5})`, '--on-c': `var(--on-clip-${idx % 5})` } as React.CSSProperties}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectSegment(seg.id);
                    }}
                    onPointerDown={(e) => {
                      if (isFixedWindow) {
                        e.stopPropagation();
                        onSelectSegment(seg.id);
                        setDragState({
                          kind: 'window-move',
                          segmentId: seg.id,
                          originX: e.clientX,
                          origStart: seg.startTime,
                          origEnd: seg.endTime,
                        });
                      }
                    }}
                    className={`slice absolute inset-y-0 pointer-events-auto transition-colors duration-100 ${
                      isFixedWindow ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    } ${
                      isRemoveMode ? 'bg-error/40' : isActive ? 'z-10' : ''
                    }`}
                  >
                    <div className="slice-top" onPointerDown={(e) => { if (!isFixedWindow) e.stopPropagation(); }}>
                      {isRemoveMode ? (
                        <span className="slice-tag !bg-error !text-on-error">Cut out {plainLength(seg.endTime - seg.startTime)}</span>
                      ) : (
                        <>
                          {widthPx >= 34 && (
                            <span
                              className="slice-tag"
                              style={{ background: isActive ? 'var(--c)' : 'var(--tag, #0e1233)', color: isActive ? 'var(--on-c)' : 'var(--on-tag, #fff)' }}
                            >
                              {widthPx >= 150 && (
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={seg.selected}
                                  aria-label={`Include ${clipName(seg.label, idx, sourceBase)}`}
                                  title={seg.selected ? 'Leave this clip out' : 'Include this clip'}
                                  className="slice-tick"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleClipSelected(seg.id);
                                  }}
                                >
                                  <span>{seg.selected && <Check className="w-3 h-3" strokeWidth={4.5} />}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                className="slice-name"
                                aria-pressed={isActive}
                                aria-label={`${clipName(seg.label, idx, sourceBase)}, ${plainLength(seg.endTime - seg.startTime)}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectSegment(seg.id);
                                }}
                              >
                                {widthPx >= 120 ? <b>{clipName(seg.label, idx, sourceBase)}</b> : null}
                                {widthPx >= 60 ? <span>{plainLength(seg.endTime - seg.startTime)}</span> : <b>{idx + 1}</b>}
                              </button>
                            </span>
                          )}
                          {isActive && widthPx >= 96 && (
                            <Menu
                              label={`More for clip ${idx + 1}`}
                              className="slice-more"
                              items={[
                                { label: seg.selected ? 'Leave this clip out' : 'Include this clip', icon: <Check className="w-4 h-4" />, onSelect: () => onToggleClipSelected(seg.id) },
                                { label: 'Download only this', icon: <Download className="w-4 h-4" />, disabled: isExporting, onSelect: () => onExportSingleClip(seg) },
                                segments.length > 1 && { label: 'Delete', icon: <Trash2 className="w-4 h-4" />, danger: true, onSelect: () => onDeleteSegment(seg.id) },
                              ]}
                            >
                              <MoreHorizontal className="w-4 h-4" strokeWidth={3} />
                            </Menu>
                          )}
                        </>
                      )}
                    </div>

                    {/* Left & Right Trim Handles (disabled in fixed-window since window slides as one block) */}
                    {!isFixedWindow && (isActive || isRemoveMode || segments.length <= 8) && (
                      <>
                        <div
                          role="slider"
                          aria-label={`Adjust start of ${seg.label}`}
                          aria-valuenow={seg.startTime}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSelectSegment(seg.id);
                            setDragState({
                              kind: 'handle-left',
                              segmentId: seg.id,
                              originX: e.clientX,
                              origStart: seg.startTime,
                              origEnd: seg.endTime,
                            });
                          }}
                          className={`absolute left-0 inset-y-0 w-6 cursor-ew-resize flex items-center justify-start pl-[2px] group z-20`}
                        >
                          <span
                            className="grip block w-2.5 h-8 transition-transform group-hover:scale-y-125"
                            style={{ background: isRemoveMode ? 'var(--color-error)' : isActive ? 'var(--c)' : '#fff' }}
                          />
                        </div>

                        <div
                          role="slider"
                          aria-label={`Adjust end of ${seg.label}`}
                          aria-valuenow={seg.endTime}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSelectSegment(seg.id);
                            setDragState({
                              kind: 'handle-right',
                              segmentId: seg.id,
                              originX: e.clientX,
                              origStart: seg.startTime,
                              origEnd: seg.endTime,
                            });
                          }}
                          className={`absolute right-0 inset-y-0 w-6 cursor-ew-resize flex items-center justify-end pr-[2px] group z-20`}
                        >
                          <span
                            className="grip block w-2.5 h-8 transition-transform group-hover:scale-y-125"
                            style={{ background: isRemoveMode ? 'var(--color-error)' : isActive ? 'var(--c)' : '#fff' }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Playhead Scrubber Needle */}
          <div
            style={{ transform: `translateX(${timeToPx(currentTime)}px)` }}
            className="absolute top-0 bottom-0 left-0 w-0 z-30 pointer-events-none"
          >
            <svg viewBox="0 0 24 28" className="absolute top-0 -left-[12px] w-6 h-7" aria-hidden="true">
              <path d="M0 0H24L13.5 28H10.5Z" fill="var(--ink)" />
            </svg>
            <div className="w-[3px] h-full -ml-[1.5px] bg-[var(--ink)] shadow-[0_0_0_1px_#ffffff66]" />
            {dragState?.kind === 'scrub' && (
              <div className="absolute -top-6 -translate-x-1/2 px-1.5 py-0.5 rounded-xs bg-[var(--ink)] text-[color:var(--on-ink)] text-[13px] font-bold tabular-nums whitespace-nowrap shadow-sm">
                {formatTimecode(currentTime)}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
