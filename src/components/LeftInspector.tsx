import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  Captions,
  Check,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FlipHorizontal2,
  ImagePlus,
  ListVideo,
  Loader2,
  Music,
  RotateCcw,
  RotateCw,
  ScanEye,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AIEnhancePlan,
  AspectPreset,
  AudioSettings,
  AutoTrimMode,
  ClipSegment,
  ColorSettings,
  EnhanceGoal,
  EnhanceProvider,
  EnhanceProviderConfig,
  ExportSettings,
  FitMode,
  InspectorTab,
  ManualCutMode,
  MediaSource,
  MotionMode,
  OutputFormat,
  OverlayPosition,
  OverlaySettings,
  PlaybackSettings,
  QualityPreset,
  RemainderPolicy,
  ResolutionPreset,
  SmartSplitSettings,
  SplitStrategy,
  SubtitleSettings,
  TransformSettings,
} from '../types/editor';
import { More } from './More';
import {
  computeOutputResolution,
  MAX_SIZE_PRESETS_MB,
  SPLIT_COUNT_PRESETS,
} from '../utils/segmentGenerator';
import { GEMINI_MODEL_PRESETS, OPENROUTER_MODEL_PRESETS } from '../utils/aiEnhance';
import { clamp, formatTimecode, parseTimecode } from '../utils/timecode';

interface LeftInspectorProps {
  source: MediaSource;
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  mode: AutoTrimMode;
  onModeChange: (mode: AutoTrimMode, splitPatch?: Partial<SmartSplitSettings>) => void;
  smartSplit: SmartSplitSettings;
  onSmartSplitChange: (next: Partial<SmartSplitSettings>, regenerate?: boolean) => void;
  remainderPolicy: RemainderPolicy;
  onRemainderPolicyChange: (policy: RemainderPolicy) => void;
  manualCutMode: ManualCutMode;
  onManualCutModeChange: (mode: ManualCutMode) => void;
  onAutoRemoveSilence: () => void;
  isAnalyzing: boolean;
  onDetectScenes: () => void;
  isDetectingScenes: boolean;
  sceneDetectPercent: number;
  onOpenChaptersModal: () => void;
  activeSegment: ClipSegment | null;
  onUpdateSegmentBounds: (id: string, start: number, end: number) => void;
  transform: TransformSettings;
  onAspectPresetChange: (preset: AspectPreset) => void;
  onFitModeChange: (fit: FitMode) => void;
  onBackdropColorChange: (hex: string) => void;
  onRotate90: () => void;
  onToggleFlipH: () => void;
  onColorChange: (next: Partial<ColorSettings>) => void;
  onResetTransform: () => void;
  overlay: OverlaySettings;
  onOverlayChange: (next: Partial<OverlaySettings>) => void;
  onUploadLogo: (file: File) => void;
  subtitles: SubtitleSettings;
  onSubtitleChange: (next: Partial<SubtitleSettings>) => void;
  onUploadSubtitles: (file: File) => void;
  audio: AudioSettings;
  onAudioChange: (next: Partial<AudioSettings>) => void;
  onUploadBgAudio: (file: File) => void;
  onClearBgAudio: () => void;
  playback: PlaybackSettings;
  onPlaybackChange: (next: Partial<PlaybackSettings>) => void;
  exportSettings: ExportSettings;
  onExportSettingsChange: (next: Partial<ExportSettings>) => void;
  onApplyPlatformPreset: (presetId: 'reels' | 'tiktok' | 'whatsapp' | 'discord' | 'square') => void;
  reencodeReasons: string[];
  enhanceGoal: EnhanceGoal;
  onEnhanceGoalChange: (goal: EnhanceGoal) => void;
  enhancePrompt: string;
  onEnhancePromptChange: (prompt: string) => void;
  enhanceProviderConfig: EnhanceProviderConfig;
  onEnhanceProviderConfigChange: (next: Partial<EnhanceProviderConfig>) => void;
  isEnhancing: boolean;
  enhanceStep: string;
  enhancePlan: AIEnhancePlan | null;
  enhanceError: string | null;
  onRunAIEnhance: () => void;
  onApplyAIVisualAudio: (plan: AIEnhancePlan) => void;
  onApplyAIFraming: (plan: AIEnhancePlan) => void;
  onApplyAISmartSplit: (plan: AIEnhancePlan) => void;
  onApplyAIClips: (plan: AIEnhancePlan) => void;
  onResetEnhancements: () => void;
  className?: string;
  hideTabBar?: boolean;
  canMerge?: boolean;
}

const ENHANCE_GOALS: Array<{ id: EnhanceGoal; label: string; hint: string }> = [
  { id: 'auto', label: 'Balanced', hint: 'Natural light, color and sound' },
  { id: 'cinematic', label: 'Movie', hint: 'Deeper contrast and richer color' },
  { id: 'social-punch', label: 'Punchy', hint: 'Bright and bold for Reels' },
  { id: 'clean-studio', label: 'Clean', hint: 'Bright, sharp picture and clear voice' },
  { id: 'podcast', label: 'Talking', hint: 'Flattering picture and clearer voice' },
];

const ASPECT_OPTIONS: Array<{ value: AspectPreset; label: string; hint: string }> = [
  { value: 'original', label: 'Original', hint: 'As filmed' },
  { value: '9:16', label: '9:16', hint: 'Reels / Shorts' },
  { value: '1:1', label: '1:1', hint: 'Square' },
  { value: '4:5', label: '4:5', hint: 'Feed' },
  { value: '16:9', label: '16:9', hint: 'Wide' },
];

const BACKDROP_SWATCHES = ['#111111', '#1f2937', '#ffffff', '#0f172a', '#292524'];
const QUICK_LENGTHS = [15, 30, 60];
const QUICK_COUNTS = SPLIT_COUNT_PRESETS.slice(0, 3) as readonly number[];
const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const FIT_LABELS: Record<FitMode, string> = { crop: 'Fill', blur: 'Blurry edges', solid: 'Color edges' };
const speedLabel = (speed: number) => (speed === 1 ? 'Normal' : `${speed}x`);
const seconds = (value: number) => `${Number(value.toFixed(2))}s`;
const secondsOrOff = (value: number) => (value === 0 ? 'Off' : seconds(value));

export const LeftInspector: React.FC<LeftInspectorProps> = ({
  source,
  activeTab,
  onTabChange,
  mode,
  onModeChange,
  smartSplit,
  onSmartSplitChange,
  remainderPolicy,
  onRemainderPolicyChange,
  manualCutMode,
  onManualCutModeChange,
  onAutoRemoveSilence,
  isAnalyzing,
  onDetectScenes,
  isDetectingScenes,
  sceneDetectPercent,
  onOpenChaptersModal,
  activeSegment,
  onUpdateSegmentBounds,
  transform,
  onAspectPresetChange,
  onFitModeChange,
  onBackdropColorChange,
  onRotate90,
  onToggleFlipH,
  onColorChange,
  onResetTransform,
  overlay,
  onOverlayChange,
  onUploadLogo,
  subtitles,
  onSubtitleChange,
  onUploadSubtitles,
  audio,
  onAudioChange,
  onUploadBgAudio,
  onClearBgAudio,
  playback,
  onPlaybackChange,
  exportSettings,
  onExportSettingsChange,
  onApplyPlatformPreset,
  reencodeReasons,
  enhanceGoal,
  onEnhanceGoalChange,
  enhancePrompt,
  onEnhancePromptChange,
  enhanceProviderConfig,
  onEnhanceProviderConfigChange,
  isEnhancing,
  enhanceStep,
  enhancePlan,
  enhanceError,
  onRunAIEnhance,
  onApplyAIVisualAudio,
  onApplyAIFraming,
  onApplyAISmartSplit,
  onApplyAIClips,
  onResetEnhancements,
  className,
  hideTabBar = false,
  canMerge = false,
}) => {
  const [customIntervalInput, setCustomIntervalInput] = useState(String(smartSplit.intervalSeconds));
  const [customCountInput, setCustomCountInput] = useState(String(smartSplit.splitCount));
  const [customMbInput, setCustomMbInput] = useState(String(smartSplit.maxSizeMB));
  const [startInput, setStartInput] = useState('00:00.00');
  const [endInput, setEndInput] = useState('00:15.00');
  const [customModelOpen, setCustomModelOpen] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [otherLength, setOtherLength] = useState(false);
  const [otherCount, setOtherCount] = useState(false);
  const [otherSize, setOtherSize] = useState(false);

  useEffect(() => {
    setCustomIntervalInput(String(smartSplit.intervalSeconds));
  }, [smartSplit.intervalSeconds]);

  useEffect(() => {
    setCustomCountInput(String(smartSplit.splitCount));
  }, [smartSplit.splitCount]);

  useEffect(() => {
    setCustomMbInput(String(smartSplit.maxSizeMB));
  }, [smartSplit.maxSizeMB]);

  useEffect(() => {
    if (activeSegment) {
      setStartInput(formatTimecode(activeSegment.startTime));
      setEndInput(formatTimecode(activeSegment.endTime));
    }
  }, [activeSegment]);

  const handleCustomIntervalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(customIntervalInput);
    if (Number.isFinite(parsed) && parsed >= 1) {
      const clamped = Math.min(Math.round(parsed), Math.max(1, Math.ceil(source.duration)));
      onSmartSplitChange({ intervalSeconds: clamped }, true);
    }
  };

  const handleCustomCountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(customCountInput, 10);
    if (Number.isFinite(parsed) && parsed >= 2) {
      onSmartSplitChange({ splitCount: clamp(parsed, 2, 50) }, true);
    }
  };

  const handleCustomMbSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(customMbInput);
    if (Number.isFinite(parsed) && parsed >= 1) {
      onSmartSplitChange({ maxSizeMB: clamp(parsed, 1, 500) }, true);
    }
  };

  const commitStartInput = () => {
    if (!activeSegment) return;
    const parsed = parseTimecode(startInput);
    if (parsed === null) {
      setStartInput(formatTimecode(activeSegment.startTime));
      return;
    }
    if (mode === 'fixed-window') {
      const len = activeSegment.endTime - activeSegment.startTime;
      const clampedStart = clamp(parsed, 0, Math.max(0, source.duration - len));
      onUpdateSegmentBounds(
        activeSegment.id,
        clampedStart,
        Math.min(source.duration, clampedStart + len)
      );
    } else {
      const clampedStart = clamp(parsed, 0, Math.max(0, activeSegment.endTime - 0.5));
      onUpdateSegmentBounds(activeSegment.id, clampedStart, activeSegment.endTime);
    }
  };

  const commitEndInput = () => {
    if (!activeSegment) return;
    const parsed = parseTimecode(endInput);
    if (parsed === null) {
      setEndInput(formatTimecode(activeSegment.endTime));
      return;
    }
    if (mode === 'fixed-window') {
      const len = activeSegment.endTime - activeSegment.startTime;
      const clampedEnd = clamp(parsed, len, source.duration);
      onUpdateSegmentBounds(activeSegment.id, Math.max(0, clampedEnd - len), clampedEnd);
    } else {
      const clampedEnd = clamp(parsed, activeSegment.startTime + 0.5, source.duration);
      onUpdateSegmentBounds(activeSegment.id, activeSegment.startTime, clampedEnd);
    }
  };

  const maxH =
    exportSettings.resolution === 'original' ? undefined : parseInt(exportSettings.resolution, 10);
  const outputRes = computeOutputResolution(
    source.width,
    source.height,
    transform.rotation,
    transform.crop,
    transform.aspectPreset,
    transform.fitMode,
    maxH
  );


  const lookTab = activeTab === 'framing' || activeTab === 'enhance';
  const shownTab: InspectorTab = lookTab ? 'framing' : activeTab;

  const showOtherLength = otherLength || !QUICK_LENGTHS.includes(smartSplit.intervalSeconds);
  const showOtherCount = otherCount || !QUICK_COUNTS.includes(smartSplit.splitCount);
  const showOtherSize =
    otherSize || !(MAX_SIZE_PRESETS_MB as readonly number[]).includes(smartSplit.maxSizeMB);

  const pickMethod = (nextMode: AutoTrimMode, strategy?: SplitStrategy) => {
    if (nextMode !== mode) onModeChange(nextMode, strategy && { strategy });
    else if (strategy && strategy !== smartSplit.strategy) onSmartSplitChange({ strategy }, true);
  };

  // How many settings inside each closed "More" differ from their defaults.
  const count = (...flags: boolean[]) => flags.filter(Boolean).length;
  const { color } = transform;
  const isVideoFile = exportSettings.format === 'mp4' || exportSettings.format === 'webm';
  const cutChanged = count(
    mode === 'batch-split' && smartSplit.snapToSilence,
    mode === 'batch-split' && smartSplit.overlapSeconds !== 0,
    mode === 'batch-split' && smartSplit.strategy !== 'count' && remainderPolicy !== 'keep',
    smartSplit.silenceThreshold !== 0.16
  );
  const lookChanged = count(
    enhanceGoal !== 'auto',
    enhanceProviderConfig.provider !== 'local',
    enhanceProviderConfig.provider !== 'local' && enhancePrompt.trim() !== '',
    transform.rotation !== 0,
    transform.flipHorizontal,
    color.videoFadeIn !== 0,
    color.videoFadeOut !== 0,
    color.brightness !== 0,
    color.contrast !== 1,
    color.saturation !== 1,
    color.sharpen !== 0,
    color.denoise,
    playback.speed !== 1,
    playback.motionMode !== 'normal'
  );
  const textChanged = count(
    overlay.showPartNumber && overlay.partPrefix !== 'Part',
    overlay.showTimestamp,
    Boolean(overlay.logoDataUrl),
    overlay.position !== 'top-left',
    overlay.opacity !== 0.9,
    subtitles.cues.length > 0 && subtitles.burnIn,
    subtitles.cues.length > 0 && !subtitles.includeSlicedSrt
  );
  const soundChanged = count(
    audio.volume !== 1,
    audio.normalize,
    audio.fadeIn !== 0,
    audio.fadeOut !== 0
  );
  const saveChanged = count(
    isVideoFile && exportSettings.quality !== 'balanced',
    exportSettings.includeCoverImages,
    exportSettings.format === 'mp4' && exportSettings.engineMode !== 'lossless'
  );
  const transformChanged =
    transform.aspectPreset !== 'original' ||
    transform.fitMode !== 'crop' ||
    transform.backdropColor !== '#111111' ||
    transform.rotation !== 0 ||
    transform.flipHorizontal ||
    color.videoFadeIn !== 0 ||
    color.videoFadeOut !== 0 ||
    color.brightness !== 0 ||
    color.contrast !== 1 ||
    color.saturation !== 1 ||
    color.sharpen !== 0 ||
    color.denoise;

  const lengthPicker = (
    <>
      <div className="opts grid-cols-4">
        {QUICK_LENGTHS.map((sec) => (
          <button
            key={sec}
            type="button"
            onClick={() => {
              setOtherLength(false);
              onSmartSplitChange({ intervalSeconds: sec }, true);
            }}
            aria-pressed={!showOtherLength && smartSplit.intervalSeconds === sec}
            className="opt"
          >
            {sec}s
          </button>
        ))}
        <button
          type="button"
          onClick={() => setOtherLength(true)}
          aria-pressed={showOtherLength}
          className="opt"
        >
          Other
        </button>
      </div>
      {showOtherLength && (
        <form onSubmit={handleCustomIntervalSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <input
              type="number"
              min={1}
              max={Math.max(1, Math.ceil(source.duration))}
              step={1}
              value={customIntervalInput}
              onChange={(e) => setCustomIntervalInput(e.target.value)}
              aria-label="Your own length in seconds"
              className="field pr-12"
            />
            <span className="hint absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
              sec
            </span>
          </div>
          <button type="submit" className="btn">
            Apply
          </button>
        </form>
      )}
    </>
  );

  return (
    <aside
      className={
        className ??
        'w-[308px] shrink-0 panel flex flex-col min-h-0'
      }
    >
      {!hideTabBar && (
        <div className="px-2 pt-1.5">
          <div role="tablist" aria-label="Tools" className="tabs">
            {(
              [
                { id: 'trim', label: 'Cut' },
                { id: 'framing', label: 'Look' },
                { id: 'overlay', label: 'Text' },
                { id: 'audio', label: 'Sound' },
              ] as const
            ).map(({ id, label }) => (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={shownTab === id}
                onClick={() => onTabChange(id)}
                className="tab"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Scrollable Inspector Content */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4">
        {activeTab === 'trim' && (
          <>
            <section className="sec grid-cols-1">
              {mode === 'batch-split' && smartSplit.strategy === 'interval' && (
                <>
                  <h3 className="h">Cut every</h3>
                  {lengthPicker}
                </>
              )}

              {mode === 'batch-split' && smartSplit.strategy === 'count' && (
                <>
                <h3 className="h">Cut into</h3>
                <div className="opts grid-cols-4">
                  {QUICK_COUNTS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setOtherCount(false);
                        onSmartSplitChange({ splitCount: n }, true);
                      }}
                      aria-pressed={!showOtherCount && smartSplit.splitCount === n}
                      aria-label={`${n} pieces`}
                      className="opt"
                    >
                      {n}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setOtherCount(true)}
                    aria-pressed={showOtherCount}
                    className="opt"
                  >
                    Other
                  </button>
                </div>
                {showOtherCount && (
                    <form onSubmit={handleCustomCountSubmit} className="flex items-center gap-2">
                      <input
                        type="number"
                        min={2}
                        max={50}
                        value={customCountInput}
                        onChange={(e) => setCustomCountInput(e.target.value)}
                        aria-label="Number of pieces"
                        className="field flex-1 min-w-0"
                      />
                      <button
                        type="submit"
                        className="btn"
                      >
                        Cut
                      </button>
                    </form>
                )}
                </>
              )}

              {mode === 'batch-split' && smartSplit.strategy === 'max-size' && (
                <>
                <h3 className="h">Keep each clip under</h3>
                    <div className="opts grid-cols-2">
                      {MAX_SIZE_PRESETS_MB.map((mb) => (
                        <button
                          key={mb}
                          type="button"
                          onClick={() => {
                            setOtherSize(false);
                            onSmartSplitChange({ maxSizeMB: mb }, true);
                          }}
                          aria-pressed={!showOtherSize && smartSplit.maxSizeMB === mb}
                          className="opt"
                        >
                          {mb} MB{mb === 10 ? ' · Discord' : mb === 16 ? ' · WhatsApp' : ''}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setOtherSize(true)}
                        aria-pressed={showOtherSize}
                        className="opt col-span-2"
                      >
                        Other
                      </button>
                    </div>
                {showOtherSize && (
                    <form onSubmit={handleCustomMbSubmit} className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={customMbInput}
                          onChange={(e) => setCustomMbInput(e.target.value)}
                          aria-label="Biggest file size in MB"
                          className="field pr-12"
                        />
                        <span className="hint absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                          MB
                        </span>
                      </div>
                      <button
                        type="submit"
                        className="btn"
                      >
                        Apply
                      </button>
                    </form>
                )}
                </>
              )}

              {mode === 'fixed-window' && (
                <>
                  <h3 className="h">One clip of</h3>
                  {lengthPicker}
                </>
              )}

              {mode === 'manual' && (
                <>
                  <h3 className="h">{manualCutMode === 'remove-middle' ? 'Cut a part out' : 'Your own cuts'}</h3>
                  <p className="hint">
                    {manualCutMode === 'remove-middle'
                      ? 'Drag the edges around the part you want gone.'
                      : 'Press Cut here to add a cut. Drag the edges to adjust.'}
                  </p>
                  <button type="button" onClick={() => pickMethod('batch-split', 'interval')} className="btn justify-self-start">
                    Back to even clips
                  </button>
                </>
              )}

                <hr className="gap" />
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={onAutoRemoveSilence}
                  className="tool"
                >
                  <AudioLines aria-hidden="true" />
                  <span>Remove the silences</span>
                  {isAnalyzing && <small>Listening…</small>}
                </button>
            </section>

            <More label="More ways to cut" changed={cutChanged}>
              <section className="sec grid-cols-1">
                <h3 className="h">Cut by</h3>
                <div className="opts grid-cols-2">
                  {(
                    [
                      { label: 'Length', mode: 'batch-split', strategy: 'interval' },
                      { label: 'Number of pieces', mode: 'batch-split', strategy: 'count' },
                      { label: 'File size', mode: 'batch-split', strategy: 'max-size' },
                      { label: 'One clip', mode: 'fixed-window', strategy: undefined },
                      { label: 'By hand', mode: 'manual', strategy: undefined },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.label}
                      type="button"
                      onClick={() => pickMethod(m.mode, m.strategy)}
                      aria-pressed={
                        mode === m.mode && (!m.strategy || smartSplit.strategy === m.strategy)
                      }
                      className="opt last:col-span-2"
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </section>

              {mode === 'manual' && (
                <section className="sec grid-cols-1">
                  <h3 className="h">What to do with the marked part</h3>
                  <div className="opts grid-cols-2">
                    <button type="button" onClick={() => onManualCutModeChange('keep-segments')} aria-pressed={manualCutMode === 'keep-segments'} className="opt">
                      Keep it
                    </button>
                    <button type="button" onClick={() => onManualCutModeChange('remove-middle')} aria-pressed={manualCutMode === 'remove-middle'} className="opt">
                      Cut it out
                    </button>
                  </div>
                </section>
              )}

              <section className="sec grid-cols-1">
                <div className="space-y-1.5">
                <button
                  type="button"
                  disabled={isDetectingScenes}
                  onClick={onDetectScenes}
                  className="tool"
                >
                  {isDetectingScenes ? (
                    <Loader2 className="animate-spin text-info" aria-hidden="true" />
                  ) : (
                    <ScanEye aria-hidden="true" />
                  )}
                  <span className="tabular-nums">
                    {isDetectingScenes
                      ? `Looking for scenes (${sceneDetectPercent}%)`
                      : 'Cut at scene changes'}
                  </span>
                </button>

                <button type="button" onClick={onOpenChaptersModal} className="tool">
                  <ListVideo aria-hidden="true" />
                  <span>Cut by chapters</span>
                </button>
                </div>
              </section>

              <section className="sec grid-cols-1">
                {mode === 'batch-split' && (
                  <>
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="row">Cut between words</div>
                      <div className="hint">Moves cuts to the nearest pause</div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={smartSplit.snapToSilence}
                      onClick={() =>
                        onSmartSplitChange({ snapToSilence: !smartSplit.snapToSilence }, true)
                      }
                      aria-label="Cut between words"
                      className="sw"
                    >
                      <span />
                    </button>
                  </div>

                  <div>
                    <div className="row mb-1.5">
                      <span>Overlap</span>
                      <span className="tabular-nums">
                        {secondsOrOff(smartSplit.overlapSeconds)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2.5}
                      step={0.5}
                      value={smartSplit.overlapSeconds}
                      aria-label="Overlap"
                      onChange={(e) =>
                        onSmartSplitChange({ overlapSeconds: parseFloat(e.target.value) }, true)
                      }
                      className="w-full astryx-range"
                    />
                  </div>
                </div>

                {/* Remainder Policy */}
                {smartSplit.strategy !== 'count' && (
                  <div>
                    <h3 className="h mb-2">Leftover at the end</h3>
                    <div className="opts grid-cols-3">
                      {(
                        [
                          { id: 'keep', label: 'Keep' },
                          { id: 'drop-short', label: 'Skip if short' },
                          { id: 'merge-last', label: 'Add to last' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onRemainderPolicyChange(opt.id)}
                          aria-pressed={remainderPolicy === opt.id}
                          className="opt"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                  </>
                )}

              <div>
                <div className="row mb-1.5">
                  <span>What counts as quiet</span>
                  <span className="tabular-nums">
                    {Math.round(smartSplit.silenceThreshold * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.45}
                  step={0.01}
                  value={smartSplit.silenceThreshold}
                  aria-label="What counts as quiet"
                  onChange={(e) =>
                    onSmartSplitChange({ silenceThreshold: parseFloat(e.target.value) }, false)
                  }
                  className="w-full astryx-range"
                />
              </div>
              </section>

              {activeSegment && (
              <section className="sec grid-cols-1">
                <div className="row">
                  <span className="h">This clip</span>
                  <span className="tabular-nums">
                    {seconds(activeSegment.endTime - activeSegment.startTime)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="hint block mb-1">Start</label>
                    <input
                      type="text"
                      value={startInput}
                      aria-label="Clip start"
                      onChange={(e) => setStartInput(e.target.value)}
                      onBlur={commitStartInput}
                      onKeyDown={(e) => e.key === 'Enter' && commitStartInput()}
                      className="field"
                    />
                  </div>
                  <div>
                    <label className="hint block mb-1">End</label>
                    <input
                      type="text"
                      value={endInput}
                      aria-label="Clip end"
                      onChange={(e) => setEndInput(e.target.value)}
                      onBlur={commitEndInput}
                      onKeyDown={(e) => e.key === 'Enter' && commitEndInput()}
                      className="field"
                    />
                  </div>
                </div>
              </section>
              )}

            <section className="sec grid-cols-1">
              <h3 className="h">Set up for an app</h3>
              <div className="opts grid-cols-2">
                {(
                  [
                    { id: 'reels', title: 'Reels / Shorts', sub: '9:16 · 15s clips' },
                    { id: 'tiktok', title: 'TikTok', sub: '9:16 · 60s clips' },
                    { id: 'whatsapp', title: 'WhatsApp', sub: 'Under 16 MB' },
                    { id: 'discord', title: 'Discord', sub: 'Under 10 MB' },
                    { id: 'square', title: 'Square post', sub: '1:1 · 30s clips' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onApplyPlatformPreset(p.id)}
                    className="opt opt-2 last:col-span-2"
                  >
                    <b>{p.title}</b>
                    <small>{p.sub}</small>
                  </button>
                ))}
              </div>
            </section>
            </More>
          </>
        )}

        {lookTab && (
          <>
            <section className="sec grid-cols-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="h">Shape</h3>
                {transformChanged && (
                  <button type="button" onClick={onResetTransform} className="btn">
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
              <div className="opts grid-cols-5">
                {ASPECT_OPTIONS.map((item) => {
                  const active = transform.aspectPreset === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => onAspectPresetChange(item.value)}
                      aria-pressed={active}
                      aria-label={`${item.value === 'original' ? 'Full' : item.label}, ${item.hint}`}
                      className="opt"
                    >
                      {item.value === 'original' ? 'Full' : item.label}
                    </button>
                  );
                })}
              </div>

              {transform.aspectPreset !== 'original' && (
                <div>
                  <h3 className="h mb-2">How it fits</h3>
                  <div className="opts grid-cols-3">
                    {(
                      [
                        { id: 'crop', label: FIT_LABELS.crop },
                        { id: 'blur', label: FIT_LABELS.blur },
                        { id: 'solid', label: FIT_LABELS.solid },
                      ] as const
                    ).map((fm) => (
                      <button
                        key={fm.id}
                        type="button"
                        onClick={() => onFitModeChange(fm.id)}
                        aria-pressed={transform.fitMode === fm.id}
                          className="opt"
                      >
                        {fm.label}
                      </button>
                    ))}
                  </div>

                  {transform.fitMode === 'solid' && (
                    <div className="mt-3">
                      <div className="row mb-2">Edge color</div>
                      <div className="flex items-center gap-1.5">
                        {BACKDROP_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => onBackdropColorChange(hex)}
                            aria-label={`Edge color ${hex}`}
                            aria-pressed={transform.backdropColor === hex}
                            style={{ backgroundColor: hex }}
                            className={`w-8 h-8 shrink-0 rounded-full border-2 cursor-pointer ${
                              transform.backdropColor === hex
                                ? 'border-info ring-2 ring-info/40'
                                : 'border-[var(--dim)]'
                            }`}
                          />
                        ))}
                        <input
                          type="color"
                          value={transform.backdropColor}
                          onChange={(e) => onBackdropColorChange(e.target.value)}
                          aria-label="Pick your own edge color"
                          className="w-8 h-8 rounded cursor-pointer bg-transparent border-0 p-0"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            <section className="sec grid-cols-1">
              <button
                type="button"
                disabled={isEnhancing}
                onClick={onRunAIEnhance}
                className="tool"
              >
                {isEnhancing ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles aria-hidden="true" />
                )}
                <span className="min-w-0 truncate">
                  {isEnhancing
                    ? enhanceStep || 'Fixing your video…'
                    : enhancePlan
                      ? 'Fix it again'
                      : 'Fix the color and sound'}
                </span>
              </button>

              {enhanceError && (
                <div
                  role="alert"
                  className="card text-[14px] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-error shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="leading-snug">{enhanceError}</span>
                </div>
              )}

                {(Math.abs(transform.color.brightness) > 0.01 ||
                  Math.abs(transform.color.contrast - 1) > 0.01 ||
                  Math.abs(transform.color.saturation - 1) > 0.01 ||
                  transform.color.sharpen > 0.02 ||
                  transform.color.denoise ||
                  audio.voiceEnhance ||
                  audio.normalize) && (
                <button type="button" onClick={onResetEnhancements} className="btn">
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  Reset color and sound
                </button>
              )}
            </section>

            {enhancePlan && (
              <>
                <section className="sec grid-cols-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="h truncate">{enhancePlan.visualStyleName}</h3>
                      {enhancePlan.engineLabel && (
                        <p className="hint truncate">{enhancePlan.engineLabel}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onApplyAIVisualAudio(enhancePlan)}
                      className="btn shrink-0"
                    >
                      Apply again
                    </button>
                  </div>
                  <p className="hint">{enhancePlan.summary}</p>

                  {/* Parameter Summary */}
                  <div className="card space-y-1">
                    <div className="row">
                      <span>Brightness</span>
                      <span className="tabular-nums">
                        {enhancePlan.color.brightness > 0 ? '+' : ''}
                        {Math.round(enhancePlan.color.brightness * 100)}%
                      </span>
                    </div>
                    <div className="row">
                      <span>Contrast</span>
                      <span className="tabular-nums">
                        {Math.round(enhancePlan.color.contrast * 100)}%
                      </span>
                    </div>
                    <div className="row">
                      <span>Color</span>
                      <span className="tabular-nums">
                        {Math.round(enhancePlan.color.saturation * 100)}%
                      </span>
                    </div>
                    <div className="row">
                      <span>Sharpness</span>
                      <span className="tabular-nums">
                        {Math.round(enhancePlan.color.sharpen * 100)}%
                      </span>
                    </div>
                    <div className="row">
                      <span>Less grain</span>
                      <span>{enhancePlan.color.denoise ? 'On' : 'Off'}</span>
                    </div>
                    <div className="row">
                      <span>Clearer voice</span>
                      <span>{enhancePlan.audio.voiceEnhance ? 'On' : 'Off'}</span>
                    </div>
                  </div>

                  {enhancePlan.notes.length > 0 && (
                    <ul className="space-y-1">
                      {enhancePlan.notes.map((note, idx) => (
                        <li key={idx} className="hint flex items-start gap-1.5">
                          <span className="text-info" aria-hidden="true">•</span>
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Recommended Framing & Pacing Actions */}
                <section className="sec grid-cols-1">
                  <h3 className="h">Try these</h3>

                  {enhancePlan.framing.recommendedAspect !== 'original' && (
                    <button
                      type="button"
                      onClick={() => onApplyAIFraming(enhancePlan)}
                      className="tool"
                    >
                      <span className="min-w-0">
                        <span className="block">
                          Make it {enhancePlan.framing.recommendedAspect} ({FIT_LABELS[enhancePlan.framing.recommendedFitMode]})
                        </span>
                        <span className="hint block font-medium">{enhancePlan.framing.reason}</span>
                      </span>
                      <small>Apply</small>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onApplyAISmartSplit(enhancePlan)}
                    className="tool"
                  >
                    <span className="min-w-0">
                      <span className="block">
                        Cut every {enhancePlan.pacing.recommendedIntervalSeconds}s
                      </span>
                      <span className="hint block font-medium">{enhancePlan.pacing.reason}</span>
                    </span>
                    <small>Apply</small>
                  </button>

                  {enhancePlan.pacing.suggestRemoveSilence && (
                    <button
                      type="button"
                      disabled={isAnalyzing}
                      onClick={onAutoRemoveSilence}
                      className="tool"
                    >
                      <AudioLines aria-hidden="true" />
                      <span>Remove the silences</span>
                    </button>
                  )}
                </section>

                {/* Suggested Highlight Clips */}
                {enhancePlan.suggestedClips.length > 0 && (
                  <section className="sec grid-cols-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="h">Best bits ({enhancePlan.suggestedClips.length})</h3>
                      <button
                        type="button"
                        onClick={() => onApplyAIClips(enhancePlan)}
                        className="btn"
                      >
                        Use these clips
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {enhancePlan.suggestedClips.map((clip, i) => (
                        <div key={i} className="card">
                          <div className="row">
                            <span className="truncate">{clip.label}</span>
                            <span className="hint tabular-nums shrink-0">
                              {formatTimecode(clip.startTime)}–{formatTimecode(clip.endTime)}
                            </span>
                          </div>
                          <p className="hint">{clip.reason}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}

            <More label="More looks" changed={lookChanged}>
              <section className="sec grid-cols-1">
              <div>
                <h3 className="h mb-2">Pick a look</h3>
                <div className="opts grid-cols-1">
                  {ENHANCE_GOALS.map((g) => {
                    const selected = enhanceGoal === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        disabled={isEnhancing}
                        onClick={() => onEnhanceGoalChange(g.id)}
                        aria-pressed={selected}
                        className="opt opt-2"
                      >
                        <b>{g.label}</b>
                        <small>{g.hint}</small>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="h mb-2">Who does the work</h3>
                <div className="opts grid-cols-3">
                  {(
                    [
                      { id: 'local', label: 'This device' },
                      { id: 'openrouter', label: 'OpenRouter' },
                      { id: 'gemini', label: 'Gemini' },
                    ] as Array<{ id: EnhanceProvider; label: string }>
                  ).map((opt) => {
                    const active = enhanceProviderConfig.provider === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isEnhancing}
                        onClick={() => {
                          setCustomModelOpen(false);
                          setShowApiKey(false);
                          onEnhanceProviderConfigChange({ provider: opt.id });
                        }}
                        aria-pressed={active}
                          className="opt"
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {enhanceProviderConfig.provider === 'local' ? (
                  <p className="hint mt-2">
                    Free, private and works offline.
                  </p>
                ) : (() => {
                  const isOpenRouter = enhanceProviderConfig.provider === 'openrouter';
                  const presets = isOpenRouter ? OPENROUTER_MODEL_PRESETS : GEMINI_MODEL_PRESETS;
                  const currentModel = isOpenRouter
                    ? enhanceProviderConfig.openRouterModel
                    : enhanceProviderConfig.geminiModel;
                  const currentApiKey = isOpenRouter
                    ? enhanceProviderConfig.openRouterApiKey
                    : enhanceProviderConfig.geminiApiKey;
                  const hasSavedKey = currentApiKey.trim().length > 0;
                  const isPreset = presets.some((p) => p.id === currentModel);
                  const showCustomInput = customModelOpen || !isPreset;
                  const selectValue = showCustomInput ? '__custom__' : currentModel;

                  return (
                    <div className="mt-3 card space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <label className="text-[14px] font-bold">
                            {isOpenRouter ? 'OpenRouter key' : 'Gemini key'}
                          </label>
                          {hasSavedKey && (
                            <span className="inline-flex items-center gap-0.5 text-info text-[13px] font-bold">
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              Saved
                            </span>
                          )}
                        </div>
                        <a
                          href={
                            isOpenRouter
                              ? 'https://openrouter.ai/keys'
                              : 'https://aistudio.google.com/apikey'
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 min-h-8 text-[13px] font-bold text-info hover:underline shrink-0"
                        >
                          <span>Get a free key</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      </div>
                      <div className="flex items-center gap-1">
                        <input
                          type={showApiKey ? 'text' : 'password'}
                          value={currentApiKey}
                          disabled={isEnhancing}
                          onChange={(e) =>
                            onEnhanceProviderConfigChange(
                              isOpenRouter
                                ? { openRouterApiKey: e.target.value }
                                : { geminiApiKey: e.target.value }
                            )
                          }
                          placeholder={isOpenRouter ? 'sk-or-v1-...' : 'AIza...'}
                          aria-label={isOpenRouter ? 'OpenRouter key' : 'Gemini key'}
                          className="field flex-1 min-w-0 !bg-surface"
                        />
                        <button
                          type="button"
                          disabled={isEnhancing}
                          onClick={() => setShowApiKey((v) => !v)}
                          aria-label={showApiKey ? 'Hide key' : 'Show key'}
                          title={showApiKey ? 'Hide key' : 'Show key'}
                          className="btn w-10 px-0 shrink-0 !bg-surface"
                        >
                          {showApiKey ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                        {hasSavedKey && (
                          <button
                            type="button"
                            disabled={isEnhancing}
                            onClick={() =>
                              onEnhanceProviderConfigChange(
                                isOpenRouter
                                  ? { openRouterApiKey: '' }
                                  : { geminiApiKey: '' }
                              )
                            }
                            aria-label="Remove saved key"
                            title="Remove saved key"
                            className="btn w-10 px-0 shrink-0 !bg-surface hover:text-error"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[14px] font-bold shrink-0">AI model</label>
                          <select
                            value={selectValue}
                            aria-label="AI model"
                            disabled={isEnhancing}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__custom__') {
                                setCustomModelOpen(true);
                                return;
                              }
                              setCustomModelOpen(false);
                              onEnhanceProviderConfigChange(
                                isOpenRouter ? { openRouterModel: val } : { geminiModel: val }
                              );
                            }}
                            className="field min-w-0 !bg-surface cursor-pointer"
                          >
                            {presets.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.label}
                              </option>
                            ))}
                            <option value="__custom__">Another model…</option>
                          </select>
                        </div>
                        {showCustomInput && (
                          <input
                            type="text"
                            value={currentModel === 'auto' ? '' : currentModel}
                            disabled={isEnhancing}
                            onChange={(e) =>
                              onEnhanceProviderConfigChange(
                                isOpenRouter
                                  ? { openRouterModel: e.target.value }
                                  : { geminiModel: e.target.value }
                              )
                            }
                            placeholder={
                              isOpenRouter ? 'e.g. google/gemini-2.5-flash' : 'e.g. gemini-2.5-flash'
                            }
                            aria-label="Model ID"
                            className="field !bg-surface"
                          />
                        )}
                      </div>
                      <p className="hint">
                        If a model is busy, another one steps in. Your key is saved in this browser.
                      </p>
                    </div>
                  );
                })()}
              </div>

              {enhanceProviderConfig.provider !== 'local' && (
                <div>
                  <label className="h block mb-2">
                    Anything else? (optional)
                  </label>
                  <input
                    type="text"
                    value={enhancePrompt}
                    disabled={isEnhancing}
                    onChange={(e) => onEnhancePromptChange(e.target.value)}
                    placeholder="e.g. brighter face, warm feel"
                    maxLength={240}
                    aria-label="Anything else? (optional)"
                    className="field"
                  />
                </div>
              )}
              </section>

            {/* Orientation */}
            <section className="sec grid-cols-1">
              <div>
                <h3 className="h">Turn and flip</h3>
                <p className="hint tabular-nums">
                  Saves at {outputRes.width}×{outputRes.height}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={onRotate90} className="tool">
                  <RotateCw aria-hidden="true" />
                  <span>Rotate</span>
                  <small>{transform.rotation}°</small>
                </button>
                <button
                  type="button"
                  onClick={onToggleFlipH}
                  aria-pressed={transform.flipHorizontal}
                  className="tool"
                >
                  <FlipHorizontal2 aria-hidden="true" />
                  <span>Mirror</span>
                  {transform.flipHorizontal && <small>On</small>}
                </button>
              </div>
            </section>

            {/* Video Fade In/Out */}
            <section className="sec grid-cols-1">
              <h3 className="h">Fade to black</h3>
              <div>
                <div className="row mb-1.5">
                  <span>Fade in</span>
                  <span className="tabular-nums">
                    {secondsOrOff(transform.color.videoFadeIn)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.1}
                  value={transform.color.videoFadeIn}
                  aria-label="Video fade in"
                  onChange={(e) => onColorChange({ videoFadeIn: parseFloat(e.target.value) })}
                  className="w-full astryx-range"
                />
              </div>
              <div>
                <div className="row mb-1.5">
                  <span>Fade out</span>
                  <span className="tabular-nums">
                    {secondsOrOff(transform.color.videoFadeOut)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.1}
                  value={transform.color.videoFadeOut}
                  aria-label="Video fade out"
                  onChange={(e) => onColorChange({ videoFadeOut: parseFloat(e.target.value) })}
                  className="w-full astryx-range"
                />
              </div>
            </section>

            {/* Color Tuning */}
            <section className="sec grid-cols-1">
              <h3 className="h">Color</h3>
              <div>
                <div className="row mb-1.5">
                  <span>Brightness</span>
                  <span className="tabular-nums">
                    {transform.color.brightness > 0 ? '+' : ''}
                    {Math.round(transform.color.brightness * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={-0.3}
                  max={0.3}
                  step={0.02}
                  value={transform.color.brightness}
                  aria-label="Brightness"
                  onChange={(e) => onColorChange({ brightness: parseFloat(e.target.value) })}
                  className="w-full astryx-range"
                />
              </div>
              <div>
                <div className="row mb-1.5">
                  <span>Contrast</span>
                  <span className="tabular-nums">
                    {Math.round(transform.color.contrast * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={1.8}
                  step={0.05}
                  value={transform.color.contrast}
                  aria-label="Contrast"
                  onChange={(e) => onColorChange({ contrast: parseFloat(e.target.value) })}
                  className="w-full astryx-range"
                />
              </div>
              <div>
                <div className="row mb-1.5">
                  <span>Saturation</span>
                  <span className="tabular-nums">
                    {Math.round(transform.color.saturation * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={transform.color.saturation}
                  aria-label="Saturation"
                  onChange={(e) => onColorChange({ saturation: parseFloat(e.target.value) })}
                  className="w-full astryx-range"
                />
              </div>
              <div>
                <div className="row mb-1.5">
                  <span>Sharpness</span>
                  <span className="tabular-nums">
                    {Math.round(transform.color.sharpen * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={transform.color.sharpen}
                  aria-label="Sharpness"
                  onChange={(e) => onColorChange({ sharpen: parseFloat(e.target.value) })}
                  className="w-full astryx-range"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="row">Less grain</div>
                  <div className="hint">Smooths out noisy, dim footage</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={transform.color.denoise}
                  onClick={() => onColorChange({ denoise: !transform.color.denoise })}
                  aria-label="Less grain"
                  className="sw"
                >
                  <span />
                </button>
              </div>
            </section>

            <section className="sec grid-cols-1">
              <div>
                <div className="row mb-2">
                  <span className="h">Speed</span>
                  <span className="tabular-nums">{speedLabel(playback.speed)}</span>
                </div>
                <div className="opts grid-cols-3">
                  {SPEED_OPTIONS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => onPlaybackChange({ speed: spd })}
                      aria-pressed={playback.speed === spd}
                          className="opt"
                    >
                      {speedLabel(spd)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="h mb-2">Direction</h3>
                <div className="opts grid-cols-3">
                  {(
                    [
                      { id: 'normal', label: 'Forward' },
                      { id: 'reverse', label: 'Backward' },
                      { id: 'boomerang', label: 'Boomerang' },
                    ] as Array<{ id: MotionMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onPlaybackChange({ motionMode: m.id })}
                      aria-pressed={playback.motionMode === m.id}
                          className="opt"
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>
            </More>
          </>
        )}

        {(activeTab === 'overlay' || activeTab === 'audio') && (
          <>
            <h3 className="h mb-2.5">Text</h3>
            <section className="sec grid-cols-1">
              <div>
                <label className="hint block mb-1">Your own text</label>
                <input
                  type="text"
                  value={overlay.watermarkText}
                  aria-label="Your own text"
                  onChange={(e) => onOverlayChange({ watermarkText: e.target.value })}
                  placeholder="@yourhandle or brand"
                  className="field"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="row">Part numbers</div>
                  <div className="hint">Adds “Part 1/4” to each clip</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={overlay.showPartNumber}
                  onClick={() => onOverlayChange({ showPartNumber: !overlay.showPartNumber })}
                  aria-label="Part numbers"
                  className="sw"
                >
                  <span />
                </button>
              </div>

              {subtitles.fileName ? (
                <div className="card flex items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold truncate">{subtitles.fileName}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onSubtitleChange({ fileName: null, cues: [], burnIn: false })
                    }
                    aria-label="Remove captions"
                    className="ibtn hover:!text-error"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="tool focus-within:outline-3 focus-within:outline-info">
                  <Captions aria-hidden="true" />
                  <span>Add captions</span>
                  <small>SRT or VTT</small>
                  <input
                    type="file"
                    accept=".srt,.vtt,text/plain,text/vtt"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadSubtitles(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
              {subtitles.cues.length > 0 && (
                <p className="hint tabular-nums">{subtitles.cues.length} {subtitles.cues.length === 1 ? 'line' : 'lines'} of captions</p>
              )}
            </section>

            <More label="More text options" changed={textChanged}>
              <section className="sec grid-cols-1">
              {overlay.showPartNumber && (
                <div>
                  <label className="hint block mb-1">Word before the number</label>
                  <input
                    type="text"
                    value={overlay.partPrefix}
                    aria-label="Word before the number"
                    onChange={(e) => onOverlayChange({ partPrefix: e.target.value })}
                    placeholder="Part"
                    className="field"
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <span className="row">Show the time</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={overlay.showTimestamp}
                  onClick={() => onOverlayChange({ showTimestamp: !overlay.showTimestamp })}
                  aria-label="Show the time"
                  className="sw"
                >
                  <span />
                </button>
              </div>

              {/* PNG Logo Upload */}
              <div>
                <span className="hint block mb-1">Your logo</span>
                {overlay.logoDataUrl ? (
                  <div className="card flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={overlay.logoDataUrl}
                        alt="Logo preview"
                        className="w-8 h-8 object-contain rounded-md bg-black/20"
                      />
                      <span className="text-[14px] font-semibold truncate">
                        {overlay.logoName || 'logo.png'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOverlayChange({ logoDataUrl: null, logoName: null })}
                      aria-label="Remove logo"
                      className="ibtn hover:!text-error"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label className="tool focus-within:outline-3 focus-within:outline-info">
                    <ImagePlus aria-hidden="true" />
                    <span>Add a logo</span>
                    <input
                      type="file"
                      accept="image/png,image/webp,image/svg+xml,image/jpeg"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onUploadLogo(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>

              {/* Position & Opacity */}
              <div>
                <span className="hint block mb-1.5">Which corner</span>
                <div className="opts grid-cols-2">
                  {(
                    [
                      { id: 'top-left', label: 'Top left' },
                      { id: 'top-right', label: 'Top right' },
                      { id: 'bottom-left', label: 'Bottom left' },
                      { id: 'bottom-right', label: 'Bottom right' },
                    ] as Array<{ id: OverlayPosition; label: string }>
                  ).map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => onOverlayChange({ position: pos.id })}
                      aria-pressed={overlay.position === pos.id}
                          className="opt"
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="row mb-1.5">
                  <span>How solid</span>
                  <span className="tabular-nums">
                    {Math.round(overlay.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={overlay.opacity}
                  aria-label="How solid"
                  onChange={(e) => onOverlayChange({ opacity: parseFloat(e.target.value) })}
                  className="w-full astryx-range"
                />
              </div>

              {subtitles.cues.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="row">Caption file for each clip</div>
                  <div className="hint">Timed to match, saved in the ZIP</div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={subtitles.includeSlicedSrt}
                      onClick={() =>
                        onSubtitleChange({ includeSlicedSrt: !subtitles.includeSlicedSrt })
                      }
                      aria-label="Caption file for each clip"
                      className="sw"
                    >
                      <span />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="row">Put captions on the video</div>
                  <div className="hint">They become part of the picture</div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={subtitles.burnIn}
                      onClick={() => onSubtitleChange({ burnIn: !subtitles.burnIn })}
                      aria-label="Put captions on the video"
                      className="sw"
                    >
                      <span />
                    </button>
                  </div>
                </div>
              )}
              </section>
            </More>
          </>
        )}

        {(activeTab === 'overlay' || activeTab === 'audio') && (
          <>
            <h3 className="h mt-6 mb-2.5">Sound</h3>
            <section className="sec grid-cols-1">
              <div className="flex items-center justify-between">
                <div>
                  <span className="row">Mute the video</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={audio.muted}
                  onClick={() => onAudioChange({ muted: !audio.muted })}
                  aria-label="Mute the video"
                  className="sw"
                >
                  <span />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <div className="row">Clearer voice</div>
                  <div className="hint">Less rumble, steadier speech</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={audio.voiceEnhance}
                  disabled={audio.muted}
                  onClick={() => onAudioChange({ voiceEnhance: !audio.voiceEnhance })}
                  aria-label="Clearer voice"
                  className="sw"
                >
                  <span />
                </button>
              </div>

              {audio.bgAudio.file ? (
                <div className="space-y-3">
                  <div className="card flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 min-w-0 text-[14px] font-semibold">
                      <Music className="w-4 h-4 text-info shrink-0" aria-hidden="true" />
                      <span className="truncate">{audio.bgAudio.name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={onClearBgAudio}
                      aria-label="Remove music"
                      className="ibtn hover:!text-error"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <div className="row mb-1.5">
                  <span>Music volume</span>
                  <span className="tabular-nums">
                        {Math.round(audio.bgAudio.volume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={audio.bgAudio.volume}
                  aria-label="Music volume"
                      onChange={(e) =>
                        onAudioChange({
                          bgAudio: { ...audio.bgAudio, volume: parseFloat(e.target.value) },
                        })
                      }
                      className="w-full astryx-range"
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="row">Repeat to fill the clip</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={audio.bgAudio.loop}
                      onClick={() =>
                        onAudioChange({
                          bgAudio: { ...audio.bgAudio, loop: !audio.bgAudio.loop },
                        })
                      }
                      aria-label="Repeat to fill the clip"
                      className="sw"
                    >
                      <span />
                    </button>
                  </div>
                </div>
              ) : (
                <label className="tool focus-within:outline-3 focus-within:outline-info">
                  <Music aria-hidden="true" />
                  <span>Add music or voiceover</span>
                  <small>MP3, WAV</small>
                  <input
                    type="file"
                    accept="audio/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadBgAudio(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
            </section>

            <More label="More sound options" changed={soundChanged}>
              <section className="sec grid-cols-1">
              <div>
                <div className="row mb-1.5">
                  <span className="inline-flex items-center gap-2">
                    {audio.muted ? <VolumeX className="w-4 h-4" aria-hidden="true" /> : <Volume2 className="w-4 h-4" aria-hidden="true" />}
                    Volume
                  </span>
                  <span className="tabular-nums">
                    {audio.muted ? '0%' : `${Math.round(audio.volume * 100)}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  disabled={audio.muted}
                  value={audio.volume}
                  aria-label="Volume"
                  onChange={(e) => onAudioChange({ volume: parseFloat(e.target.value) })}
                  className="w-full astryx-range disabled:opacity-40"
                />
              </div>

              <div>
                <div className="row mb-1.5">
                  <span>Sound fade in</span>
                  <span className="tabular-nums">
                    {secondsOrOff(audio.fadeIn)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.1}
                  disabled={audio.muted}
                  value={audio.fadeIn}
                  aria-label="Sound fade in"
                  onChange={(e) => onAudioChange({ fadeIn: parseFloat(e.target.value) })}
                  className="w-full astryx-range disabled:opacity-40"
                />
              </div>

              <div>
                <div className="row mb-1.5">
                  <span>Sound fade out</span>
                  <span className="tabular-nums">
                    {secondsOrOff(audio.fadeOut)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.1}
                  disabled={audio.muted}
                  value={audio.fadeOut}
                  aria-label="Sound fade out"
                  onChange={(e) => onAudioChange({ fadeOut: parseFloat(e.target.value) })}
                  className="w-full astryx-range disabled:opacity-40"
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <div className="row">Even out the volume</div>
                  <div className="hint">Keeps loud and quiet parts level</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={audio.normalize}
                  disabled={audio.muted}
                  onClick={() => onAudioChange({ normalize: !audio.normalize })}
                  aria-label="Even out the volume"
                  className="sw"
                >
                  <span />
                </button>
              </div>
              </section>
            </More>
          </>
        )}

        {activeTab === 'export' && (
          <>
            <section className="sec grid-cols-1">
              {canMerge && (
                <div>
                  <h3 className="h mb-2">Save as</h3>
                  <div className="opts grid-cols-2">
                    {(
                      [
                        { id: 'individual', label: 'Separate clips' },
                        { id: 'merge', label: 'One video' },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onExportSettingsChange({ deliveryMode: d.id })}
                        aria-pressed={exportSettings.deliveryMode === d.id}
                        className="opt"
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                  {exportSettings.deliveryMode === 'merge' && (
                    <div className="row mt-3">
                      <span>Fade between clips</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={exportSettings.mergeFadeDip > 0}
                        onClick={() =>
                          onExportSettingsChange({
                            mergeFadeDip: exportSettings.mergeFadeDip > 0 ? 0 : 0.4,
                          })
                        }
                        aria-label="Fade between clips"
                        className="sw"
                      >
                        <span />
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div>
                <h3 className="h mb-2">File type</h3>
                <div className="opts grid-cols-5">
                  {(
                    [
                      { id: 'mp4', label: 'MP4' },
                      { id: 'webm', label: 'WebM' },
                      { id: 'gif', label: 'GIF' },
                      { id: 'mp3', label: 'MP3' },
                      { id: 'wav', label: 'WAV' },
                    ] as Array<{ id: OutputFormat; label: string }>
                  ).map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => onExportSettingsChange({ format: fmt.id })}
                      aria-pressed={exportSettings.format === fmt.id}
                          className="opt"
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
              </div>

              {isVideoFile && (
                  <div>
                    <h3 className="h mb-2">Picture size</h3>
                <div className="opts grid-cols-4">
                      {(
                        [
                          { id: 'original', label: 'Original' },
                          { id: '1080', label: '1080p' },
                          { id: '720', label: '720p' },
                          { id: '480', label: '480p' },
                        ] as Array<{ id: ResolutionPreset; label: string }>
                      ).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => onExportSettingsChange({ resolution: r.id })}
                          aria-pressed={exportSettings.resolution === r.id}
                          className="opt"
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>
              )}
            </section>

            <More label="More save options" changed={saveChanged}>
              <section className="sec grid-cols-1">
                {isVideoFile && (
                  <div>
                    <h3 className="h mb-2">Quality</h3>
                <div className="opts grid-cols-3">
                      {(
                        [
                          { id: 'high', label: 'Best' },
                          { id: 'balanced', label: 'Balanced' },
                          { id: 'compact', label: 'Small file' },
                        ] as Array<{ id: QualityPreset; label: string }>
                      ).map((q) => (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => onExportSettingsChange({ quality: q.id })}
                          aria-pressed={exportSettings.quality === q.id}
                          className="opt"
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              {/* Cover JPG bundling & Lossless Engine Preference */}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="row">Cover pictures</div>
                  <div className="hint">A JPG for each clip, in the ZIP</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={exportSettings.includeCoverImages}
                  onClick={() =>
                    onExportSettingsChange({
                      includeCoverImages: !exportSettings.includeCoverImages,
                    })
                  }
                  aria-label="Cover pictures"
                  className="sw"
                >
                  <span />
                </button>
              </div>

              {exportSettings.format === 'mp4' && (
                <div>
                  <h3 className="h mb-2">How to cut</h3>
                <div className="opts grid-cols-2">
                    <button
                      type="button"
                      onClick={() => onExportSettingsChange({ engineMode: 'lossless' })}
                      aria-pressed={exportSettings.engineMode === 'lossless'}
                          className="opt"
                    >
                      Fast, same quality
                    </button>
                    <button
                      type="button"
                      onClick={() => onExportSettingsChange({ engineMode: 'reencode' })}
                      aria-pressed={exportSettings.engineMode === 'reencode'}
                          className="opt"
                    >
                      Exact cuts
                    </button>
                  </div>

                  {reencodeReasons.length > 0 && exportSettings.engineMode === 'lossless' && (
                    <p className="hint mt-2 flex items-start gap-1.5">
                      <Download className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>With these changes, saving takes a little longer.</span>
                    </p>
                  )}
                </div>
              )}
              </section>
            </More>
          </>
        )}
      </div>
    </aside>
  );
};
