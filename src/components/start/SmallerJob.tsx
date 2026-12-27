import React from 'react';
import { planSmaller, SIZE_TARGETS } from '../../utils/jobs';
import type { SizeTargetId } from '../../utils/lastJob';
import type { MediaSource } from '../../types/editor';
import { formatSize, type Job, nameAndLength, useThumbnail } from './helpers';
import { ErrorBox, Player, useFocusAfterJob, Working } from './parts';

export const targetById = (id: SizeTargetId) => SIZE_TARGETS.find((t) => t.id === id) ?? SIZE_TARGETS[0];

const LINES = {
  sharp: 'Still looks sharp',
  softer: 'A little softer than before',
  blurry: 'It will look blurry. A shorter clip would look better.',
  'too-long': 'Too long to fit. Cut it shorter first.',
  'already-fits': 'It already fits',
} as const;

interface SmallerJobProps {
  source: MediaSource;
  targetId: SizeTargetId;
  job: Job;
  headingRef: React.Ref<HTMLHeadingElement>;
  onTarget: (id: SizeTargetId) => void;
  onStart: () => void;
  onOpenEditor: () => void;
  /** Too long to fit: trim it first. */
  onCutShorter: () => void;
}

export const SmallerJob: React.FC<SmallerJobProps> = ({
  source,
  targetId,
  job,
  headingRef,
  onTarget,
  onStart,
  onOpenEditor,
  onCutShorter,
}) => {
  const poster = useThumbnail(source.url, 1280);
  const main = useFocusAfterJob(job);
  const plan = planSmaller(source, targetById(targetId).mb);
  // Without a length the sizes would only be a guess.
  const known = Number.isFinite(source.duration) && source.duration > 0;
  const tooLong = known && plan.verdict === 'too-long';
  const after = tooLong ? null : plan.estimatedBytes;

  return (
    <div className="start-card start-split on-white">
      <Player
        url={source.url}
        label={nameAndLength(source.name, source.duration)}
        poster={poster}
        portrait={source.height > source.width}
      />
      <div className="start-side">
        <h1 ref={headingRef} tabIndex={-1} className="start-title">
          Where’s it going?
        </h1>
        {job.running ? (
          <Working job={job} />
        ) : (
          <>
            <fieldset className="start-choices">
              <legend className="sr-only">Where’s it going?</legend>
              {SIZE_TARGETS.map((target) => (
                <label key={target.id} className="start-choice">
                  <input
                    type="radio"
                    name="start-size"
                    value={target.id}
                    checked={target.id === targetId}
                    onChange={() => onTarget(target.id)}
                  />
                  <span className="start-dot" aria-hidden="true" />
                  <b>{target.label}</b>
                  <span className="start-limit">up to {target.mb} MB</span>
                </label>
              ))}
            </fieldset>

            {known && (
              <div className="start-sizes">
                <div>
                  <p>
                    <span>Now</span>
                    <span>{formatSize(source.size)}</span>
                  </p>
                  <span className="start-bar start-bar-now" aria-hidden="true" />
                </div>
                <div className="start-after">
                  <p>
                    <span>After</span>
                    <span>{after === null ? '' : formatSize(after)}</span>
                  </p>
                  <span className="start-bar" aria-hidden="true">
                    {after !== null && (
                      <span style={{ width: `${Math.min(100, (after / source.size) * 100)}%` }} />
                    )}
                  </span>
                </div>
                <p className="start-verdict" aria-live="polite">
                  {LINES[plan.verdict]}
                </p>
              </div>
            )}

            <div className="start-actions">
              {job.error ? (
                <ErrorBox message={job.error}>
                  <button ref={main} type="button" className="start-btn start-btn-main" onClick={onStart}>
                    Try again
                  </button>
                </ErrorBox>
              ) : (
                <button
                  ref={main}
                  type="button"
                  className="start-btn start-btn-main"
                  onClick={tooLong ? onCutShorter : onStart}
                >
                  {tooLong
                    ? 'Cut it shorter'
                    : plan.verdict === 'already-fits'
                      ? 'Save it anyway'
                      : 'Make it smaller'}
                </button>
              )}
              <button type="button" className="start-link" onClick={onOpenEditor}>
                Change more in the editor
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
