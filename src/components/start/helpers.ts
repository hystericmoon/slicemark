import { useCallback, useEffect, useRef, useState } from 'react';
import type { JobOptions, JobResult } from '../../utils/jobs';

export const isVideoFile = (file: File) =>
  file.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v)$/i.test(file.name);

export const NOT_A_VIDEO = "That isn't a video. Try an MP4, MOV or WebM.";

/** 1 MB is 1,000,000 bytes, the same as the size limits. */
export function formatSize(bytes: number): string {
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  const mb = bytes / 1_000_000;
  return `${mb < 10 ? Math.round(mb * 10) / 10 : Math.round(mb)} MB`;
}

export function formatLength(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.max(1, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

export const nameAndLength = (name: string, duration: number) =>
  [name, formatLength(duration)].filter(Boolean).join(' · ');

export function useIsPhone(): boolean {
  const query = '(max-width: 639px)';
  const [phone, setPhone] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setPhone(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return phone;
}

/** One frame from near the start, as a data URL. Gives null if the browser can't draw one. */
function grabFrame(url: string, maxSide: number): Promise<string | null> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    let settled = false;
    const finish = (data: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.onloadeddata = video.onseeked = video.onerror = null;
      video.removeAttribute('src');
      video.load();
      resolve(data);
    };
    const draw = () => {
      const { videoWidth: w, videoHeight: h } = video;
      if (!w || !h) return finish(null);
      const scale = Math.min(1, maxSide / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return finish(null);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      finish(canvas.toDataURL('image/jpeg', 0.8));
    };
    const timer = window.setTimeout(() => finish(null), 6000);
    video.onerror = () => finish(null);
    video.onseeked = draw;
    video.onloadeddata = () => {
      const at = Number.isFinite(video.duration) ? Math.min(1, video.duration / 10) : 0;
      if (at > 0) video.currentTime = at;
      else draw();
    };
    video.src = url;
  });
}

export function useThumbnail(url: string | undefined, maxSide = 640): string | null {
  const [thumb, setThumb] = useState<{ url: string; data: string | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let live = true;
    void grabFrame(url, maxSide).then((data) => live && setThumb({ url, data }));
    return () => {
      live = false;
    };
  }, [url, maxSide]);
  return thumb && thumb.url === url ? thumb.data : null;
}

export interface JobState {
  running: boolean;
  percent: number;
  message: string;
  error: string | null;
}

const IDLE: JobState = { running: false, percent: 0, message: '', error: null };

/**
 * Runs one job at a time. Jobs are only ever started from event handlers, never
 * from effects, so StrictMode cannot start one twice.
 */
export function useJob() {
  const [state, setState] = useState<JobState>(IDLE);
  const current = useRef<AbortController | null>(null);

  const start = useCallback(
    (run: (options: JobOptions) => Promise<JobResult>, onDone: (result: JobResult) => void) => {
      if (current.current) return;
      const controller = new AbortController();
      current.current = controller;
      setState({ running: true, percent: 0, message: 'Getting ready', error: null });
      run({
        signal: controller.signal,
        onProgress: (p) => {
          if (current.current === controller) setState({ running: true, ...p, error: null });
        },
      }).then(
        (result) => {
          if (current.current !== controller) {
            URL.revokeObjectURL(result.url);
            return;
          }
          current.current = null;
          setState(IDLE);
          onDone(result);
        },
        (err: unknown) => {
          if (current.current !== controller) return;
          current.current = null;
          const e = err as { name?: string; message?: string };
          setState(
            e?.name === 'AbortError'
              ? IDLE
              : { ...IDLE, error: e?.message || 'Something went wrong. Try another file.' }
          );
        }
      );
    },
    []
  );

  /** Stops a running job, if any, and clears the last error. */
  const reset = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setState(IDLE);
  }, []);

  useEffect(
    () => () => {
      current.current?.abort();
      current.current = null;
    },
    []
  );

  useEffect(() => {
    if (!state.running) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [state.running]);

  return { ...state, start, reset };
}

export type Job = ReturnType<typeof useJob>;
