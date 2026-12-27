import React from 'react';
import { Check, Download, History, Sparkles, Trash2, X } from 'lucide-react';
import { LocalHistoryEntry } from '../types/editor';
import { useDialog } from './useDialog';

interface HistoryModalProps {
  open: boolean;
  entries: LocalHistoryEntry[];
  hasLoadedVideo: boolean;
  onApplyEntry: (entry: LocalHistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

function formatHistoryTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr ago`;

  const date = new Date(timestamp);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  open,
  entries,
  hasLoadedVideo,
  onApplyEntry,
  onDeleteEntry,
  onClearAll,
  onClose,
}) => {
  const panelRef = useDialog(open, onClose);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="dlg w-full max-w-lg"
      >
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h2 id="history-title" className="dlg-h">
              Your history
            </h2>
            <p className="hint mt-1">
              Saved only in this browser. No account needed.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {entries.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="btn"
              >
                Clear all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close history"
              className="ibtn"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {entries.length === 0 ? (
          <div className="card !py-10 text-center">
            <History className="w-8 h-8 mx-auto mb-3" aria-hidden="true" />
            <p className="h">Nothing here yet</p>
            <p className="hint mt-1 max-w-sm mx-auto">
              Auto tune or save a video and it shows up here.
            </p>
          </div>
        ) : (
          <div className="max-h-[60vh] overflow-y-auto studio-scroll space-y-2">
            {entries.map((entry) => {
              const isTune = entry.kind === 'autotune';
              return (
                <div
                  key={entry.id}
                  className="card flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 text-[13px] font-bold ${
                          isTune ? 'text-info' : ''
                        }`}
                      >
                        {isTune ? (
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {isTune ? 'Auto tune' : 'Saved'}
                      </span>
                      <span className="text-[15px] font-bold truncate">
                        {entry.label}
                      </span>
                      <span className="hint">
                        · {formatHistoryTime(entry.createdAt)}
                      </span>
                    </div>

                    <div className="hint truncate">
                      {entry.fileName} · {entry.resolution}
                    </div>
                    <div className="hint truncate">
                      {entry.detail}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                    <button
                      type="button"
                      disabled={!hasLoadedVideo}
                      onClick={() => {
                        onApplyEntry(entry);
                        onClose();
                      }}
                      title={
                        hasLoadedVideo
                          ? 'Use this color and sound on your video'
                          : 'Open a video to use this look'
                      }
                      className="btn !bg-surface"
                    >
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>Use this look</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label={`Delete ${entry.label}`}
                      title="Delete"
                      className="ibtn !w-10 !h-10 hover:!text-error"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
