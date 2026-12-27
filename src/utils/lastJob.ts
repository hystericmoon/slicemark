import type { AspectPreset, ExportSettings, FitMode } from '../types/editor';
import { SIZE_TARGETS } from './jobs';

const STORAGE_KEY = 'slicemark_last_job';

export type SizeTargetId = (typeof SIZE_TARGETS)[number]['id'];

export interface EditorLastJob {
  v: 1;
  kind: 'editor';
  label: string;
  cut: 'interval' | 'quiet' | 'whole';
  intervalSeconds: number;
  aspectPreset: AspectPreset;
  fitMode: FitMode;
  exportSettings: ExportSettings;
}

export type LastJob =
  | { v: 1; kind: 'smaller'; label: string; targetId: SizeTargetId }
  | { v: 1; kind: 'join'; label: string; match: boolean }
  | EditorLastJob;

/** What the editor should set up once a video from the start screen has loaded. */
export type EditorPreset = 'cut' | 'quiet' | 'vertical' | 'gif' | 'sound' | EditorLastJob;

const oneOf = (value: unknown, allowed: readonly unknown[]) => allowed.includes(value);

const ASPECTS: AspectPreset[] = ['original', '9:16', '1:1', '16:9', '4:5'];

function isLastJob(value: unknown): value is LastJob {
  if (!value || typeof value !== 'object') return false;
  const job = value as Record<string, unknown>;
  if (job.v !== 1 || typeof job.label !== 'string' || !job.label) return false;
  if (job.kind === 'smaller') return SIZE_TARGETS.some((t) => t.id === job.targetId);
  if (job.kind === 'join') return typeof job.match === 'boolean';
  if (job.kind !== 'editor') return false;
  const out = job.exportSettings as Record<string, unknown> | null;
  return (
    oneOf(job.cut, ['interval', 'quiet', 'whole']) &&
    typeof job.intervalSeconds === 'number' &&
    job.intervalSeconds > 0 &&
    oneOf(job.aspectPreset, ASPECTS) &&
    oneOf(job.fitMode, ['crop', 'blur', 'solid']) &&
    Boolean(out) &&
    typeof out === 'object' &&
    ['engineMode', 'format', 'resolution', 'quality', 'deliveryMode'].every((k) => typeof out?.[k] === 'string')
  );
}

export function loadLastJob(): LastJob | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return isLastJob(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLastJob(job: LastJob): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(job));
  } catch {
    // Storage is full or blocked. The next visit simply starts without it.
  }
}

export function clearLastJob(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

const SHAPE_WORDS: Record<AspectPreset, string> = {
  original: '',
  '9:16': 'Vertical',
  '1:1': 'Square',
  '16:9': 'Wide',
  '4:5': 'Tall',
};

/** The line on the “Same as last time” tile. */
export function editorJobLabel(job: Omit<EditorLastJob, 'v' | 'kind' | 'label'>): string {
  const { format } = job.exportSettings;
  if (format === 'mp3' || format === 'wav') return 'Just the sound';
  const shape = SHAPE_WORDS[job.aspectPreset];
  if (format === 'gif') return shape ? `${shape} GIF` : 'A GIF';
  const cut =
    job.cut === 'interval'
      ? `${job.intervalSeconds}-second clips`
      : job.cut === 'quiet'
        ? 'quiet parts removed'
        : 'the whole video';
  return shape ? `${shape}, ${cut}` : cut.charAt(0).toUpperCase() + cut.slice(1);
}
