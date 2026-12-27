import React, { useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import type { Job } from './helpers';

export const ErrorBox: React.FC<{ message: string; children?: React.ReactNode }> = ({ message, children }) => (
  <div role="alert" className="start-error">
    <p>{message}</p>
    {children}
  </div>
);

/** Progress, what is happening, and Cancel. */
export const Working: React.FC<{ job: Job }> = ({ job }) => {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus({ preventScroll: true }), []);
  return (
    <div className="start-working">
      <div className="start-working-line">
        <p aria-live="polite">{job.message}</p>
        <b>{job.percent}%</b>
      </div>
      <div
        className="start-progress"
        role="progressbar"
        aria-label={job.message}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={job.percent}
      >
        <span style={{ width: `${job.percent}%` }} />
      </div>
      <button ref={cancel} type="button" className="start-btn start-btn-soft" onClick={job.reset}>
        Cancel
      </button>
    </div>
  );
};

/** Puts focus back on a button after a job is cancelled, or on Try again after it fails. */
export function useFocusAfterJob(job: Job) {
  const button = useRef<HTMLButtonElement>(null);
  const was = useRef(job.running);
  useEffect(() => {
    if (was.current && !job.running) button.current?.focus({ preventScroll: true });
    was.current = job.running;
  }, [job.running]);
  return button;
}

/** A video with a name pill, and one big button to play it. */
export const Player: React.FC<{
  url: string;
  label: string;
  poster: string | null;
  portrait: boolean;
}> = ({ url, label, poster, portrait }) => {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  return (
    <div className="start-player" data-started={started} data-portrait={portrait}>
      <video
        ref={video}
        src={url}
        poster={poster ?? undefined}
        preload="metadata"
        playsInline
        controls={started}
        tabIndex={started ? 0 : -1}
        aria-label={label}
      />
      {!started && (
        <button
          type="button"
          className="start-play"
          aria-label="Play the video"
          onClick={() => {
            setStarted(true);
            void video.current?.play().catch(() => undefined);
            video.current?.focus();
          }}
        >
          <Play aria-hidden="true" fill="currentColor" />
        </button>
      )}
      <p className="start-player-name">{label}</p>
    </div>
  );
};
