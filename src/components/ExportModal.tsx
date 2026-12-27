import React from 'react';
import { AlertCircle, CheckCircle2, Download, Loader2, X } from 'lucide-react';
import { ExportProgressState } from '../types/editor';
import { triggerBrowserDownload } from '../utils/ffmpegEngine';
import type { EditorLastJob } from '../utils/lastJob';
import { RememberJob } from './RememberJob';
import { useDialog } from './useDialog';

interface ExportModalProps {
  state: ExportProgressState;
  /** What was just saved, so it can be repeated next time. */
  job: EditorLastJob | null;
  onCancel: () => void;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  state,
  job,
  onCancel,
  onClose,
}) => {
  const isBusy =
    state.status === 'loading-engine' ||
    state.status === 'processing' ||
    state.status === 'packaging';

  const panelRef = useDialog(state.status !== 'idle', onClose, !isBusy);

  if (state.status === 'idle') return null;

  const kind =
    state.format === 'mp3' || state.format === 'wav'
      ? 'audio'
      : state.format === 'gif'
        ? 'GIF'
        : 'video';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
    >
      <div ref={panelRef} tabIndex={-1} className="dlg w-full max-w-md">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="export-modal-title" className="dlg-h">
              {state.status === 'done'
                ? `Your ${kind} is ready`
                : state.status === 'error'
                  ? 'That didn’t work'
                  : `Making your ${kind}`}
            </h2>
            <p className="hint mt-1">
              {state.format === 'mp3' || state.format === 'wav'
                ? `${state.format.toUpperCase()} audio, made on this device`
                : state.format === 'gif'
                  ? 'Animated GIF, made on this device'
                  : state.format === 'webm'
                    ? 'WebM video, made on this device'
                    : state.usedReencode
                      ? 'MP4, re-saved with your changes on this device'
                      : 'Fast, same quality, made on this device'}
            </p>
          </div>
          {!isBusy && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="ibtn"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="mt-5">
          {isBusy && (
            <>
              <div className="row mb-2">
                <span className="inline-flex items-center gap-2 truncate min-w-0">
                  <Loader2 className="w-4 h-4 animate-spin text-info shrink-0" />
                  <span className="truncate">{state.message}</span>
                </span>
                <span className="tabular-nums shrink-0">
                  {state.overallPercent}%
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={state.overallPercent}
                className="h-4 w-full rounded-md bg-[var(--soft)] overflow-hidden"
              >
                <div
                  className="h-full bg-[#2b46ff] transition-transform duration-150 origin-left"
                  style={{
                    transform: `scaleX(${Math.max(0.02, state.overallPercent / 100)})`,
                  }}
                />
              </div>

              <div className="hint mt-2.5 flex items-center justify-between tabular-nums">
                <span>
                  Clip {Math.max(1, state.currentClipIndex)} of {Math.max(1, state.totalClips)}
                </span>
                <span>This clip: {state.clipPercent}%</span>
              </div>
            </>
          )}

          {state.status === 'done' && (
            <div className="card flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[15px] font-bold">{state.message}</p>
                <p className="hint mt-1">
                  Your download started on its own. Didn’t get it? Download it again.
                </p>
              </div>
            </div>
          )}

          {state.status === 'done' && job && (
            <div className="mt-4">
              <RememberJob job={job} />
            </div>
          )}

          {state.status === 'error' && (
            <div role="alert" className="card flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-error shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[15px] font-bold text-error">
                  {state.error || 'Something went wrong while saving.'}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          {isBusy ? (
            <button
              type="button"
              onClick={onCancel}
              className="btn"
            >
              Cancel
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="btn"
              >
                Close
              </button>
              {state.status === 'done' && state.downloadUrl && state.downloadFilename && (
                <button
                  type="button"
                  onClick={() =>
                    triggerBrowserDownload(state.downloadUrl!, state.downloadFilename!)
                  }
                  className="cta"
                >
                  <Download className="w-5 h-5" aria-hidden="true" />
                  <span>Download again</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
