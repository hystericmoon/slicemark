import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import { MediaSource } from '../types/editor';
import { getFFmpegInstance, resetFFmpegInstance } from './ffmpegEngine';
import { sanitizeFilename } from './timecode';

/*
 * Whole-file video jobs: shrink to a size limit, join several videos, and take
 * parts out of one. They all use the one shared ffmpeg instance, so run one job
 * (or export) at a time: cancelling or failing a job restarts the engine.
 */

export interface JobProgress {
  percent: number;
  message: string;
}

export interface JobResult {
  url: string;
  filename: string;
  bytes: number;
  width: number;
  height: number;
  duration: number;
}

export interface JobOptions {
  onProgress?: (p: JobProgress) => void;
  signal?: AbortSignal;
}

export type Range = [start: number, end: number]; // seconds

export const SIZE_TARGETS: readonly {
  id: 'whatsapp' | 'email' | 'discord';
  label: string;
  mb: number;
}[] = [
  { id: 'whatsapp', label: 'WhatsApp', mb: 64 },
  { id: 'email', label: 'Email', mb: 25 },
  { id: 'discord', label: 'Discord', mb: 20 },
];

export type SizeVerdict = 'already-fits' | 'sharp' | 'softer' | 'blurry' | 'too-long';

export interface SmallerPlan {
  verdict: SizeVerdict;
  width: number;
  height: number;
  videoKbps: number;
  audioKbps: number;
  estimatedBytes: number;
}

const BYTES_PER_MB = 1_000_000;
const AIM_RATIO = 0.94;
const AUDIO_KBPS = 96;
const LOW_AUDIO_KBPS = 64;
const LOW_TOTAL_KBPS = 400;
const MIN_VIDEO_KBPS = 100;
const MAX_FPS = 30;
const SHORT_SIDE_STEPS = [1080, 720, 480, 360];
/** Bits per pixel per frame needed to keep a resolution. */
const GOOD_BPP = 0.05;
const BLURRY_BPP = 0.03;
/** Output/source short side below which the loss of detail is noticeable. */
const SHARP_MIN_SCALE = 0.6;
const BLURRY_MAX_SCALE = 0.4;
const SHARP_ANYWAY_SHORT_SIDE = 720;
const BLURRY_BELOW_SHORT_SIDE = 480;
const MAX_RETRIES = 2;

const MAX_OUTPUT_SHORT_SIDE = 1080;
const OUTPUT_SAMPLE_RATE = 48000;
const SAMPLES_PER_FRAME = OUTPUT_SAMPLE_RATE / MAX_FPS;

const TRIM_MAX_FPS = 60;
/** A read frame rate above this is a timestamp unit, not a real rate. */
const TRIM_NONSENSE_FPS = 240;
const USUAL_FPS = [24, 25, 30, 50, 60];
const TRIM_MIN_SECONDS = 0.05;
/** Seconds decoded before each kept part, so a held frame is still there at the cut. */
const TRIM_PREROLL = 1;
const TRIM_FADE_SAMPLES = OUTPUT_SAMPLE_RATE / 100;

const TOO_LONG_MESSAGE =
  'This video is too long to fit that size. Cut a shorter clip first, then try again.';

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

function fitShortSide(width: number, height: number, shortSide: number) {
  const scale = Math.min(1, shortSide / Math.min(width, height));
  // Round down when keeping the source size, so it is never upscaled.
  const round = scale === 1 ? (n: number) => Math.max(2, Math.floor(n / 2) * 2) : even;
  return { width: round(width * scale), height: round(height * scale) };
}

/** Picks bitrates and resolution for a byte budget, ignoring the current file size. */
function planEncode(source: MediaSource, targetMb: number): SmallerPlan {
  const aimBytes = targetMb * BYTES_PER_MB * AIM_RATIO;
  const totalKbps = (aimBytes * 8) / source.duration / 1000;
  const audioKbps = !source.hasAudio ? 0 : totalKbps < LOW_TOTAL_KBPS ? LOW_AUDIO_KBPS : AUDIO_KBPS;
  const videoKbps = Math.max(0, Math.floor(totalKbps - audioKbps));
  const fps = Math.min(source.fps > 0 ? source.fps : MAX_FPS, MAX_FPS);

  const sourceShort = Math.min(source.width, source.height);
  const candidates = [sourceShort, ...SHORT_SIDE_STEPS.filter((s) => s < sourceShort)];
  const bppAt = (size: { width: number; height: number }) =>
    (videoKbps * 1000) / (size.width * size.height * fps);

  let size = fitShortSide(source.width, source.height, sourceShort);
  for (const shortSide of candidates) {
    size = fitShortSide(source.width, source.height, shortSide);
    if (bppAt(size) >= GOOD_BPP) break;
  }

  const bpp = bppAt(size);
  const outShort = Math.min(size.width, size.height);
  const scale = outShort / sourceShort;
  let verdict: SizeVerdict = 'softer';
  if (videoKbps < MIN_VIDEO_KBPS) {
    verdict = 'too-long';
  } else if (bpp < BLURRY_BPP || (scale < BLURRY_MAX_SCALE && outShort < BLURRY_BELOW_SHORT_SIDE)) {
    verdict = 'blurry';
  } else if (bpp >= GOOD_BPP && (scale >= SHARP_MIN_SCALE || outShort >= SHARP_ANYWAY_SHORT_SIDE)) {
    verdict = 'sharp';
  }

  return {
    verdict,
    ...size,
    videoKbps,
    audioKbps,
    estimatedBytes: Math.round(((videoKbps + audioKbps) * 1000 * source.duration) / 8),
  };
}

/**
 * Predicts what makeSmaller will produce. If source.duration is unknown (0 or
 * Infinity) and the file does not already fit, the numbers are placeholders;
 * makeSmaller itself reads the real duration from the file.
 */
export function planSmaller(source: MediaSource, targetMb: number): SmallerPlan {
  const known = Number.isFinite(source.duration) && source.duration > 0;
  if (source.size < targetMb * BYTES_PER_MB) {
    const totalKbps = known ? (source.size * 8) / source.duration / 1000 : 0;
    const audioKbps = source.hasAudio ? Math.min(AUDIO_KBPS, Math.round(totalKbps)) : 0;
    return {
      verdict: 'already-fits',
      width: source.width,
      height: source.height,
      videoKbps: Math.max(0, Math.round(totalKbps - audioKbps)),
      audioKbps,
      estimatedBytes: source.size,
    };
  }
  if (!known) {
    return {
      verdict: 'softer',
      ...fitShortSide(source.width, source.height, SHORT_SIDE_STEPS[1]),
      videoKbps: 0,
      audioKbps: 0,
      estimatedBytes: Math.round(targetMb * BYTES_PER_MB * AIM_RATIO),
    };
  }
  return planEncode(source, targetMb);
}

interface MediaInfo {
  duration: number;
  fps: number;
  hasVideo: boolean;
  hasAudio: boolean;
  /** False when the header has no duration, as in many recorded webm files. */
  hasHeaderDuration: boolean;
}

interface Job {
  ff: FFmpeg;
  /** Registers a virtual file name for cleanup and returns it. */
  temp: (name: string) => string;
  remove: (name: string) => Promise<void>;
  report: (percent: number, message: string) => void;
  /** Runs ffmpeg; `onTime` receives the output position in seconds. */
  run: (args: string[], onTime?: (seconds: number) => void) => Promise<void>;
  write: (name: string, file: File) => Promise<string>;
  inspect: (name: string) => Promise<MediaInfo>;
  read: (name: string) => Promise<Uint8Array<ArrayBuffer>>;
}

const abortError = () => new DOMException('The job was cancelled.', 'AbortError');

let jobCounter = 0;

async function runJob<T>(options: JobOptions, body: (job: Job) => Promise<T>): Promise<T> {
  const { signal, onProgress } = options;
  if (signal?.aborted) throw abortError();

  let last = 0;
  const report = (percent: number, message: string) => {
    if (signal?.aborted) return;
    last = Math.max(last, Math.min(100, Math.round(percent)));
    onProgress?.({ percent: last, message });
  };

  let ff: FFmpeg | null = null;
  let rejectAbort: (reason: unknown) => void = () => undefined;
  const aborted = new Promise<never>((_, reject) => (rejectAbort = reject));
  aborted.catch(() => undefined);
  const onAbort = () => {
    // Before the engine has loaded there is nothing running to stop.
    if (ff) resetFFmpegInstance();
    rejectAbort(abortError());
  };
  signal?.addEventListener('abort', onAbort, { once: true });

  const temps = new Set<string>();
  const prefix = `job${++jobCounter}_`;
  try {
    report(0, 'Getting ready');
    const engine = await Promise.race([getFFmpegInstance(), aborted]);
    ff = engine;

    const run: Job['run'] = async (args, onTime) => {
      const onProgressEvent = ({ time }: { time: number }) => {
        // After a stream copy, the next run's first event is a huge "no timestamp" value.
        if (time > 0 && time < 1e15) onTime?.(time / 1_000_000);
      };
      engine.on('progress', onProgressEvent);
      try {
        const code = await engine.exec(args);
        if (code !== 0) {
          throw new Error('Something went wrong while processing this video. Try another file.');
        }
      } finally {
        engine.off('progress', onProgressEvent);
      }
    };

    const logOf = async (args: string[]) => {
      let text = '';
      const onLog = ({ message }: { message: string }) => {
        text += `${message}\n`;
      };
      engine.on('log', onLog);
      try {
        await engine.exec(args);
      } finally {
        engine.off('log', onLog);
      }
      return text;
    };

    const toSeconds = (m: RegExpMatchArray) => +m[1] * 3600 + +m[2] * 60 + +m[3];

    const inspect: Job['inspect'] = async (name) => {
      const log = await logOf(['-i', name]);
      const video = log
        .split('\n')
        .find((l) => /Stream #0:.*: Video:/.test(l) && !l.includes('attached pic'));
      const header = log.match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/);
      let duration = header ? toSeconds(header) : 0;
      const hasHeaderDuration = duration > 0;
      if (duration <= 0) {
        // Recorded webm files often have no duration header: walk the packets.
        const walk = await logOf(['-i', name, '-c', 'copy', '-f', 'null', '-']);
        const times = [...walk.matchAll(/time=\s*(\d+):(\d+):(\d+(?:\.\d+)?)/g)];
        duration = times.length ? toSeconds(times[times.length - 1]) : 0;
      }
      return {
        duration,
        fps: Number(video?.match(/([\d.]+) fps/)?.[1] ?? 0),
        hasVideo: Boolean(video),
        hasAudio: /Stream #0:.*: Audio:/.test(log),
        hasHeaderDuration,
      };
    };

    const temp = (name: string) => {
      temps.add(prefix + name);
      return prefix + name;
    };

    const result = await body({
      ff: engine,
      temp,
      report,
      run,
      inspect,
      remove: async (name) => {
        await engine.deleteFile(name).catch(() => undefined);
        temps.delete(name);
      },
      write: async (name, file) => {
        const path = temp(name);
        const data = await fetchFile(file);
        if (signal?.aborted) throw abortError();
        await engine.writeFile(path, data);
        return path;
      },
      read: async (name) => (await engine.readFile(name)) as Uint8Array<ArrayBuffer>,
    });
    if (signal?.aborted) throw abortError();
    report(100, 'Done');
    return result;
  } catch (err) {
    if (signal?.aborted) throw abortError();
    // A crashed or out-of-memory core stays broken, so start fresh next time.
    resetFFmpegInstance();
    if (err instanceof Error) throw err;
    throw new Error('Something went wrong while processing this video. It may be too large.');
  } finally {
    signal?.removeEventListener('abort', onAbort);
    // After a restart the files are already gone and these calls just fail.
    for (const name of temps) await ff?.deleteFile(name).catch(() => undefined);
  }
}

const baseName = (name: string) => sanitizeFilename(name.replace(/\.[^/.]+$/, ''));

const inputExt = (name: string) => name.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase() ?? 'mp4';

function toResult(
  blob: Blob,
  filename: string,
  width: number,
  height: number,
  duration: number
): JobResult {
  return { url: URL.createObjectURL(blob), filename, bytes: blob.size, width, height, duration };
}

/**
 * Returns an mp4 (H.264 + AAC) that is under targetMb (1 MB = 1,000,000 bytes).
 * An mp4 that already fits is returned unchanged. Rejects with a plain-language
 * Error, or an AbortError DOMException when cancelled.
 * The caller must URL.revokeObjectURL(result.url) when finished with it.
 */
export async function makeSmaller(
  source: MediaSource,
  targetMb: number,
  options: JobOptions = {}
): Promise<JobResult> {
  const limit = targetMb * BYTES_PER_MB;
  const filename = `${baseName(source.name)}-smaller.mp4`;
  const fits = source.size < limit;
  const isMp4 = source.file.type === 'video/mp4' || /\.(mp4|m4v)$/i.test(source.name);
  const knownDuration = Number.isFinite(source.duration) && source.duration > 0;

  if (fits && isMp4 && knownDuration) {
    if (options.signal?.aborted) throw abortError();
    options.onProgress?.({ percent: 100, message: 'Already small enough' });
    return toResult(source.file, filename, source.width, source.height, source.duration);
  }

  return runJob(options, async (job) => {
    job.report(3, 'Reading your video');
    const input = await job.write(`in.${inputExt(source.name)}`, source.file);
    const info = await job.inspect(input);
    if (!info.hasVideo || info.duration <= 0) {
      throw new Error('Could not read this video. Try an MP4, WebM, or MOV file.');
    }
    if (fits && isMp4) {
      return toResult(source.file, filename, source.width, source.height, info.duration);
    }

    const duration = knownDuration ? source.duration : info.duration;
    const plan = planEncode({ ...source, duration, hasAudio: info.hasAudio }, targetMb);
    if (plan.verdict === 'too-long') throw new Error(TOO_LONG_MESSAGE);

    // A file that only needs converting keeps its size and is capped, not filled.
    const size = fits
      ? fitShortSide(source.width, source.height, Math.min(source.width, source.height))
      : plan;
    const fps = Math.min(info.fps || MAX_FPS, MAX_FPS);
    const output = job.temp('out.mp4');
    const message = fits ? 'Converting to MP4' : 'Making it smaller';
    const spans = [
      [8, 88],
      [88, 93],
      [93, 98],
    ];
    let videoKbps = plan.videoKbps;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const [from, to] = spans[attempt];
      const label = attempt === 0 ? message : 'Squeezing it a bit more';
      job.report(from, label);
      await job.run(
        [
          '-i', input,
          '-map', '0:V:0',
          ...(info.hasAudio ? ['-map', '0:a:0', '-c:a', 'aac', '-b:a', `${plan.audioKbps}k`, '-ac', '2'] : []),
          '-vf', `fps=${fps},scale=${size.width}:${size.height},setsar=1`,
          '-c:v', 'libx264',
          '-preset', 'veryfast',
          ...(fits ? ['-crf', '23'] : ['-b:v', `${videoKbps}k`]),
          '-maxrate', `${videoKbps}k`,
          '-bufsize', `${videoKbps * 2}k`,
          '-pix_fmt', 'yuv420p',
          '-movflags', '+faststart',
          '-y', output,
        ],
        (seconds) => job.report(from + (to - from) * Math.min(1, seconds / duration), label)
      );
      const bytes = await job.read(output);
      if (bytes.length < limit) {
        job.report(98, 'Finishing up');
        const made = await job.inspect(output);
        return toResult(
          new Blob([bytes], { type: 'video/mp4' }),
          filename,
          size.width,
          size.height,
          made.duration
        );
      }
      videoKbps = Math.max(1, Math.floor(videoKbps * ((limit * AIM_RATIO) / bytes.length) * 0.95));
    }
    throw new Error('Could not get this video under the size limit. Cut a shorter clip and try again.');
  });
}

/**
 * Joins two or more videos, in order, with hard cuts, into one mp4. The frame
 * size follows the first video (short side at most 1080); the others are fitted
 * inside it with black bars. `match` (default true) evens out loudness.
 * Rejects with a plain-language Error, or an AbortError DOMException when cancelled.
 * The caller must URL.revokeObjectURL(result.url) when finished with it.
 */
export async function joinVideos(
  sources: MediaSource[],
  options: JobOptions & { match?: boolean } = {}
): Promise<JobResult> {
  if (sources.length < 2) throw new Error('Choose at least two videos to join.');
  const match = options.match ?? true;
  const { width, height } = fitShortSide(sources[0].width, sources[0].height, MAX_OUTPUT_SHORT_SIDE);
  const filename = `${baseName(sources[0].name)}-joined.mp4`;

  return runJob(options, async (job) => {
    const parts: string[] = [];
    let totalFrames = 0;
    const share = 88 / sources.length;

    for (let i = 0; i < sources.length; i++) {
      const source = sources[i];
      const from = 3 + share * i;
      const label = `Preparing video ${i + 1} of ${sources.length}`;
      job.report(from, label);

      const input = await job.write(`in${i}.${inputExt(source.name)}`, source.file);
      const info = await job.inspect(input);
      if (!info.hasVideo || info.duration <= 0) {
        throw new Error(`Could not read "${source.name}". Try an MP4, WebM, or MOV file.`);
      }

      // Picture and sound are cut to exactly the same length so sync cannot drift.
      const frames = Math.max(1, Math.round(info.duration * MAX_FPS));
      const samples = frames * SAMPLES_PER_FRAME;
      totalFrames += frames;

      const videoChain =
        `[0:V:0]fps=${MAX_FPS}:start_time=0,scale=iw*sar:ih,` +
        `scale=${width}:${height}:force_original_aspect_ratio=decrease:force_divisible_by=2,` +
        `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,format=yuv420p,` +
        `tpad=stop_mode=clone:stop_duration=1,trim=end_frame=${frames}[v]`;
      const audioChain = info.hasAudio
        ? `[0:a:0]aresample=${OUTPUT_SAMPLE_RATE}:async=1:first_pts=0,` +
          (match ? `loudnorm=I=-16:TP=-1.5:LRA=11,aresample=${OUTPUT_SAMPLE_RATE},` : '') +
          `aformat=sample_fmts=s16:channel_layouts=stereo,apad,atrim=end_sample=${samples}[a]`
        : `anullsrc=r=${OUTPUT_SAMPLE_RATE}:cl=stereo,atrim=end_sample=${samples},` +
          `aformat=sample_fmts=s16[a]`;

      // PCM sound here: AAC padding on every part would add up to audible gaps.
      const part = job.temp(`part${i}.mov`);
      await job.run(
        [
          '-i', input,
          '-filter_complex', `${videoChain};${audioChain}`,
          '-map', '[v]',
          '-map', '[a]',
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-crf', '21',
          '-c:a', 'pcm_s16le',
          '-video_track_timescale', '15360',
          '-y', part,
        ],
        (seconds) => job.report(from + share * Math.min(1, seconds / info.duration), label)
      );
      await job.remove(input);
      parts.push(part);
    }

    const duration = totalFrames / MAX_FPS;
    job.report(91, 'Joining them together');
    const list = job.temp('list.txt');
    await job.ff.writeFile(list, parts.map((p) => `file '${p}'`).join('\n'));
    const output = job.temp('out.mp4');
    await job.run(
      [
        '-f', 'concat',
        '-safe', '0',
        '-i', list,
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-movflags', '+faststart',
        '-y', output,
      ],
      (seconds) => job.report(91 + 7 * Math.min(1, seconds / duration), 'Joining them together')
    );
    for (const part of parts) await job.remove(part);

    const bytes = await job.read(output);
    return toResult(new Blob([bytes], { type: 'video/mp4' }), filename, width, height, duration);
  });
}

/** The frame rate to export at, as a number and as ffmpeg should be told it. */
function trimFrameRate(read: number) {
  if (!(read >= 1 && read <= TRIM_NONSENSE_FPS)) return { fps: MAX_FPS, rate: `${MAX_FPS}` };
  const capped = Math.min(read, TRIM_MAX_FPS);
  // The log rounds 30000/1001 and friends to two decimals.
  const whole = Math.round((capped * 1001) / 1000);
  if (Math.abs(capped - (whole * 1000) / 1001) < 0.006) {
    return { fps: (whole * 1000) / 1001, rate: `${whole * 1000}/1001` };
  }
  // Phones record at an uneven rate, so a 30 fps clip can read as 29.8. Saving at
  // that average would drop a frame now and then.
  const usual = USUAL_FPS.find((f) => Math.abs(capped - f) / f < 0.03);
  if (usual) return { fps: usual, rate: `${usual}` };
  return { fps: capped, rate: `${capped}` };
}

/** Clamps to the video and drops slivers. Rejects when nothing is left. */
function cleanRanges(keep: Range[], duration: number): Range[] {
  const ranges = keep
    .map(([start, end]): Range => [Math.max(0, start), Math.min(duration, end)])
    .filter(([start, end]) => end - start >= TRIM_MIN_SECONDS);
  if (!ranges.length) throw new Error('Nothing is left to save. Put a part back first.');
  return ranges;
}

/**
 * Saves the parts of a video listed in `keep` (seconds, sorted, not
 * overlapping), in order, as one mp4. Cuts are exact to the frame, with a very
 * short fade in the sound at each cut. The frame size follows the source (short
 * side at most 1080) and the frame rate too (at most 60).
 * Rejects with a plain-language Error, or an AbortError DOMException when cancelled.
 * The caller must URL.revokeObjectURL(result.url) when finished with it.
 */
export async function trimVideo(
  source: MediaSource,
  keep: Range[],
  options: JobOptions = {}
): Promise<JobResult> {
  const knownDuration = Number.isFinite(source.duration) && source.duration > 0;
  // Fail before starting the engine when there is clearly nothing to do.
  cleanRanges(keep, knownDuration ? source.duration : Infinity);
  const { width, height } = fitShortSide(source.width, source.height, MAX_OUTPUT_SHORT_SIDE);
  const filename = `${baseName(source.name)}-trimmed.mp4`;

  return runJob(options, async (job) => {
    job.report(3, 'Reading your video');
    let input = await job.write(`in.${inputExt(source.name)}`, source.file);
    const info = await job.inspect(input);
    if (!info.hasVideo || info.duration <= 0) {
      throw new Error('Could not read this video. Try an MP4, WebM, or MOV file.');
    }
    const duration = knownDuration ? source.duration : info.duration;
    const ranges = cleanRanges(keep, duration);

    // Recorded files have no seek index. Copying the streams (no re-encode)
    // adds one, so each part can still be reached without decoding the rest.
    if (!info.hasHeaderDuration) {
      const indexed = job.temp('indexed.mkv');
      await job.run(['-i', input, '-map', '0:V:0', '-map', '0:a:0?', '-c', 'copy', '-y', indexed]);
      await job.remove(input);
      input = indexed;
    }

    const { fps, rate } = trimFrameRate(info.fps);
    const samplesAt = (frame: number) => Math.round((frame * OUTPUT_SAMPLE_RATE) / fps);
    const inputs: string[] = [];
    const chains: string[] = [];
    let totalFrames = 0;

    ranges.forEach(([start, end], i) => {
      // Picture and sound are cut to exactly the same length so sync cannot drift.
      const frames = Math.max(1, Math.round((end - start) * fps));
      const samples = samplesAt(totalFrames + frames) - samplesAt(totalFrames);
      totalFrames += frames;

      const before = Math.min(Math.floor(start * fps), Math.round(TRIM_PREROLL * fps));
      const seek = Math.max(0, start - before / fps);
      inputs.push('-ss', seek.toFixed(6), '-t', (end - seek + 0.5).toFixed(6), '-i', input);

      chains.push(
        `[${i}:V:0]fps=${rate}:start_time=0,trim=start_frame=${before},setpts=PTS-STARTPTS,` +
          `tpad=stop_mode=clone:stop_duration=2,trim=end_frame=${frames}[v${i}]`
      );
      if (!info.hasAudio) return;
      const skip = Math.round((start - seek) * OUTPUT_SAMPLE_RATE);
      const fade = Math.min(TRIM_FADE_SAMPLES, Math.floor(samples / 2));
      chains.push(
        `[${i}:a:0]aresample=${OUTPUT_SAMPLE_RATE}:async=1:first_pts=0,` +
          `aformat=sample_fmts=fltp:channel_layouts=stereo,apad,` +
          `atrim=start_sample=${skip}:end_sample=${skip + samples},asetpts=PTS-STARTPTS` +
          (start > 0.01 ? `,afade=t=in:start_sample=0:nb_samples=${fade}` : '') +
          (end < duration - 0.01
            ? `,afade=t=out:start_sample=${samples - fade}:nb_samples=${fade}`
            : '') +
          `[a${i}]`
      );
    });

    const pads = ranges.map((_, i) => `[v${i}]${info.hasAudio ? `[a${i}]` : ''}`).join('');
    chains.push(
      `${pads}concat=n=${ranges.length}:v=1:a=${info.hasAudio ? 1 : 0}` +
        `[joined]${info.hasAudio ? '[a]' : ''}`,
      `[joined]scale=iw*sar:ih,` +
        `scale=${width}:${height}:force_original_aspect_ratio=decrease:force_divisible_by=2,` +
        `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,format=yuv420p[v]`
    );

    const length = totalFrames / fps;
    const output = job.temp('out.mp4');
    const label = 'Taking the parts out';
    job.report(3, label);
    await job.run(
      [
        ...inputs,
        '-filter_complex', chains.join(';'),
        '-map', '[v]',
        ...(info.hasAudio
          ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '160k', '-ar', `${OUTPUT_SAMPLE_RATE}`, '-ac', '2']
          : []),
        '-r', rate,
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '20',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
        '-y', output,
      ],
      (seconds) => job.report(3 + 95 * Math.min(1, seconds / length), label)
    );
    job.report(98, 'Finishing up');
    await job.remove(input);

    const bytes = await job.read(output);
    return toResult(new Blob([bytes], { type: 'video/mp4' }), filename, width, height, length);
  });
}
