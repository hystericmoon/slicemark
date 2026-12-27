import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { triggerBrowserDownload } from '../../utils/ffmpegEngine';
import type { JobResult } from '../../utils/jobs';
import type { LastJob } from '../../utils/lastJob';
import { JobIcon } from '../JobIcons';
import { RememberJob } from '../RememberJob';
import { formatSize, useThumbnail } from './helpers';
import { Player } from './parts';

export type MoreJob = 'trim' | 'smaller' | 'vertical' | 'gif' | 'sound';

const MORE: { preset: MoreJob; label: string }[] = [
  { preset: 'vertical', label: 'Vertical' },
  { preset: 'gif', label: 'GIF' },
  { preset: 'sound', label: 'Just the sound' },
];

interface JobDoneProps {
  result: JobResult;
  /** Missing after a trim: the same cuts never fit another video. */
  remember?: LastJob;
  headingRef: React.Ref<HTMLHeadingElement>;
  trimmed: boolean;
  onChangeCuts: () => void;
  onMore: (what: MoreJob) => void;
}

export const JobDone: React.FC<JobDoneProps> = ({
  result,
  remember,
  headingRef,
  trimmed,
  onChangeCuts,
  onMore,
}) => {
  const next: (typeof MORE)[number] = trimmed
    ? { preset: 'smaller', label: 'Make it smaller' }
    : { preset: 'trim', label: 'Trim it' };
  const poster = useThumbnail(result.url, 1280);
  // Made ahead of time: sharing has to happen straight from the tap.
  const [shareFile, setShareFile] = useState<File | null>(null);

  useEffect(() => {
    let live = true;
    void fetch(result.url)
      .then((r) => r.blob())
      .then((blob) => {
        const file = new File([blob], result.filename, { type: blob.type || 'video/mp4' });
        if (live && typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) setShareFile(file);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [result]);

  const share = () => {
    if (!shareFile) return;
    // Closing the share sheet rejects too, and is not an error. Save again is right there.
    void navigator.share({ files: [shareFile] }).catch(() => undefined);
  };

  return (
    <div className="start-card start-split on-white">
      <Player url={result.url} label={result.filename} poster={poster} portrait={result.height > result.width} />
      <div className="start-side">
        <div className="start-done-head">
          <span className="start-tick" aria-hidden="true">
            <Check />
          </span>
          <div>
            <h1 ref={headingRef} tabIndex={-1} className="start-title">
              Done
            </h1>
            <p>It’s in your downloads · {formatSize(result.bytes)}</p>
          </div>
        </div>

        <div className="start-save">
          {shareFile && (
            <button type="button" className="start-btn start-btn-main" onClick={share}>
              Share it
            </button>
          )}
          <button
            type="button"
            className={`start-btn ${shareFile ? 'start-btn-soft' : 'start-btn-main'}`}
            onClick={() => triggerBrowserDownload(result.url, result.filename)}
          >
            Save again
          </button>
        </div>

        {trimmed && (
          <button type="button" className="start-btn start-btn-soft" onClick={onChangeCuts}>
            Change the cuts
          </button>
        )}
        {remember && (
          <div className="start-remember">
            <RememberJob job={remember} />
          </div>
        )}

        <div className="start-more">
          <h2>Do more with this video</h2>
          <div>
            {[next, ...MORE].map(({ preset, label }) => (
              <button key={preset} type="button" onClick={() => onMore(preset)}>
                <JobIcon name={preset} />
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
