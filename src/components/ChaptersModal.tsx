import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, ListVideo, X } from 'lucide-react';
import { ClipSegment } from '../types/editor';
import { triggerBrowserDownload } from '../utils/ffmpegEngine';
import { formatSegmentsAsChapters, parseChaptersToSegments } from '../utils/subtitles';
import { useDialog } from './useDialog';

interface ChaptersModalProps {
  open: boolean;
  duration: number;
  segments: ClipSegment[];
  onApplySegments: (segments: ClipSegment[]) => void;
  onClose: () => void;
}

const SAMPLE_PLACEHOLDER = `00:00 Intro
00:15 First look
00:30 The details
00:45 Wrap up
01:00 Goodbye`;

export const ChaptersModal: React.FC<ChaptersModalProps> = ({
  open,
  duration,
  segments,
  onApplySegments,
  onClose,
}) => {
  const [tab, setTab] = useState<'import' | 'export'>('import');
  const [rawInput, setRawInput] = useState('');
  const [copied, setCopied] = useState(false);

  const parsedPreview = useMemo(
    () => parseChaptersToSegments(rawInput, duration),
    [rawInput, duration]
  );

  const exportedChapters = useMemo(
    () => formatSegmentsAsChapters(segments),
    [segments]
  );

  const panelRef = useDialog(open, onClose);

  if (!open) return null;

  const handleApply = () => {
    if (parsedPreview.length === 0) return;
    onApplySegments(parsedPreview);
    onClose();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportedChapters);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadJson = () => {
    const payload = JSON.stringify(
      segments.map((s, i) => ({
        index: i + 1,
        label: s.label,
        startTime: s.startTime,
        endTime: s.endTime,
        duration: Number((s.endTime - s.startTime).toFixed(2)),
        selected: s.selected,
      })),
      null,
      2
    );
    const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
    triggerBrowserDownload(url, 'slicemark_chapters.json');
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chapters-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="dlg w-full max-w-lg max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-2">
            <ListVideo className="w-6 h-6" aria-hidden="true" />
            <h2 id="chapters-modal-title" className="dlg-h">
              Cut by chapters
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="ibtn"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Segmented Switch */}
        <div className="opts grid-cols-2 mb-4">
          <button
            type="button"
            onClick={() => setTab('import')}
            aria-pressed={tab === 'import'}
            className="opt"
          >
            Paste times
          </button>
          <button
            type="button"
            onClick={() => setTab('export')}
            aria-pressed={tab === 'export'}
            className="opt"
          >
            Copy your chapters
          </button>
        </div>

        {tab === 'import' ? (
          <div>
            <p className="hint mb-2">
              Paste one time per line, like <code className="font-sans font-bold">00:15 Demo</code>. Each line becomes a named clip.
            </p>
            <textarea
              rows={6}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder={SAMPLE_PLACEHOLDER}
              aria-label="Your chapter times"
              className="field !p-3 resize-none"
            />
            <div className="mt-2.5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setRawInput(SAMPLE_PLACEHOLDER)}
                className="btn"
              >
                Try an example
              </button>
              <span className="hint tabular-nums" aria-live="polite">
                {parsedPreview.length} {parsedPreview.length === 1 ? 'clip' : 'clips'} found
              </span>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="btn"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={parsedPreview.length === 0}
                onClick={handleApply}
                className="cta"
              >
                {parsedPreview.length === 0
                  ? 'Make clips'
                  : `Make ${parsedPreview.length} ${parsedPreview.length === 1 ? 'clip' : 'clips'}`}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <p className="hint mb-2">
              Copy your cuts as YouTube chapters, or download them as a JSON file.
            </p>
            <pre className="card w-full max-h-48 overflow-auto studio-scroll font-sans text-[15px] tabular-nums whitespace-pre-wrap">
              {exportedChapters}
            </pre>

            <div className="mt-5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="btn"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download JSON file</span>
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="cta"
              >
                {copied ? <Check className="w-5 h-5" aria-hidden="true" /> : <Copy className="w-5 h-5" aria-hidden="true" />}
                <span>{copied ? 'Copied' : 'Copy chapters'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
