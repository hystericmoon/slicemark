import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import type { MediaSource } from '../../types/editor';
import { formatLength, type Job, useThumbnail } from './helpers';
import { ErrorBox, useFocusAfterJob, Working } from './parts';

export interface Clip {
  id: number;
  source: MediaSource;
}

export const clipTitle = (clip: Clip) => clip.source.name.replace(/\.[^/.]+$/, '') || clip.source.name;

const Thumb: React.FC<{ url: string }> = ({ url }) => {
  const thumb = useThumbnail(url);
  return thumb ? <img src={thumb} alt="" draggable={false} /> : <span className="start-thumb-empty" />;
};

interface JoinJobProps {
  clips: Clip[];
  match: boolean;
  job: Job;
  headingRef: React.Ref<HTMLHeadingElement>;
  onClips: (clips: Clip[]) => void;
  onMatch: (match: boolean) => void;
  onAdd: () => void;
  onStart: () => void;
  announce: (text: string) => void;
}

export const JoinJob: React.FC<JoinJobProps> = ({
  clips,
  match,
  job,
  headingRef,
  onClips,
  onMatch,
  onAdd,
  onStart,
  announce,
}) => {
  const main = useFocusAfterJob(job);
  const list = useRef<HTMLOListElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const dragged = useRef<number | null>(null);
  const [refocus, setRefocus] = useState<{ id: number; action: string } | null>(null);
  const total = clips.reduce((sum, c) => sum + (c.source.duration || 0), 0);
  const ready = clips.length >= 2;

  // Moving a card moves its DOM node, which drops focus. Put it back.
  useEffect(() => {
    if (!refocus) return;
    list.current
      ?.querySelector<HTMLButtonElement>(`[data-clip="${refocus.id}"] [data-action="${refocus.action}"]`)
      ?.focus();
  }, [refocus]);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= clips.length || from === to) return;
    const next = [...clips];
    const [clip] = next.splice(from, 1);
    next.splice(to, 0, clip);
    onClips(next);
    announce(`${clipTitle(clip)} is now ${to + 1} of ${next.length}`);
  };

  const remove = (index: number) => {
    const next = clips.filter((_, i) => i !== index);
    onClips(next);
    announce(`${clipTitle(clips[index])} removed`);
    const neighbour = next[Math.min(index, next.length - 1)];
    if (neighbour) setRefocus({ id: neighbour.id, action: 'remove' });
  };

  return (
    <div className="start-card start-join on-white">
      <div className="start-join-head">
        <h1 ref={headingRef} tabIndex={-1} className="start-title">
          What order?
        </h1>
        {!job.running && (
          <button ref={addButton} type="button" className="start-btn start-btn-soft start-add" onClick={onAdd}>
            <Plus aria-hidden="true" />
            Add a video
          </button>
        )}
      </div>

      <ol ref={list} className="start-clips" data-few={clips.length < 3}>
        {clips.map((clip, i) => {
          const title = clipTitle(clip);
          return (
            <li
              key={clip.id}
              data-clip={clip.id}
              draggable={!job.running}
              onDragStart={(e) => {
                dragged.current = clip.id;
                e.dataTransfer.setData('text/plain', title);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragEnd={() => (dragged.current = null)}
              onDragOver={(e) => dragged.current !== null && e.preventDefault()}
              onDrop={(e) => {
                const from = clips.findIndex((c) => c.id === dragged.current);
                dragged.current = null;
                if (from < 0) return;
                e.preventDefault();
                move(from, i);
              }}
            >
              <div className="start-thumb">
                <Thumb url={clip.source.url} />
                <span className="start-number" aria-hidden="true">
                  {i + 1}
                </span>
                {!job.running && (
                  <button
                    type="button"
                    className="start-remove"
                    data-action="remove"
                    aria-label={`Remove ${title}`}
                    onClick={() => remove(i)}
                  >
                    <X aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="start-clip-row">
                <p>
                  <b title={clip.source.name}>{title}</b>
                  <span>{formatLength(clip.source.duration)}</span>
                </p>
                {!job.running &&
                  ([-1, 1] as const).map((step) => {
                    const action = step < 0 ? 'earlier' : 'later';
                    const off = step < 0 ? i === 0 : i === clips.length - 1;
                    return (
                      <button
                        key={action}
                        type="button"
                        className="start-round"
                        data-action={action}
                        aria-label={`Move ${title} ${action}`}
                        aria-disabled={off}
                        onClick={() => {
                          if (off) return;
                          move(i, i + step);
                          setRefocus({ id: clip.id, action });
                        }}
                      >
                        {step < 0 ? <ChevronLeft aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
                      </button>
                    );
                  })}
              </div>
            </li>
          );
        })}
      </ol>

      {job.running ? (
        <Working job={job} />
      ) : (
        <>
          {job.error && (
            <ErrorBox message={job.error}>
              <button ref={main} type="button" className="start-btn start-btn-main" onClick={onStart}>
                Try again
              </button>
            </ErrorBox>
          )}
          <div className="start-join-foot">
            <div className="start-match">
              <button
                type="button"
                role="switch"
                aria-checked={match}
                aria-label="Match size and loudness"
                aria-describedby="start-match-hint"
                className="start-switch"
                onClick={() => onMatch(!match)}
              >
                <span aria-hidden="true">
                  <span />
                </span>
              </button>
              <p>
                <b>Match size and loudness</b>
                <span id="start-match-hint">So the clips feel like one video</span>
              </p>
            </div>
            <div className="start-go">
              {total > 20 * 60 && <p className="start-note">Long videos may not finish on this device</p>}
              {!ready && <p className="start-note">Add one more video to join</p>}
              {!job.error && (
                <button
                  ref={main}
                  type="button"
                  className="start-btn start-btn-main"
                  disabled={!ready}
                  onClick={onStart}
                >
                  {ready ? `Join ${clips.length} videos` : 'Join videos'}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
