import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  AutoTrimMode,
  ClipSegment,
  ExportSettings,
  FilmstripFrame,
  ManualCutMode,
} from '../types/editor';
import { findNearestThumbnail } from '../utils/mediaAnalysis';
import { Menu } from './Menu';
import { clipName, plainLength, plainTime } from '../utils/plain';

interface ClipQueueProps {
  /** Source file name, cleaned and without its extension. */
  sourceBase: string;
  segments: ClipSegment[];
  activeSegmentId: string | null;
  filmstrip: FilmstripFrame[];
  mode: AutoTrimMode;
  manualCutMode: ManualCutMode;
  exportSettings: ExportSettings;
  isExporting: boolean;
  onSelectSegment: (id: string) => void;
  onPreviewSegment: (segment: ClipSegment) => void;
  onToggleClipSelected: (id: string) => void;
  onSelectAll: (selected: boolean) => void;
  onRenameSegment: (id: string, label: string) => void;
  onDeleteSegment: (id: string) => void;
  onReorderSegments: (fromIndex: number, toIndex: number) => void;
  onAddManualClip: () => void;
  onDeliveryChange: (mode: ExportSettings['deliveryMode']) => void;
  onOpenOptions: () => void;
  onExportSingleClip: (segment: ClipSegment) => void;
  onExportBatch: () => void;
  className?: string;
}

export const ClipQueue: React.FC<ClipQueueProps> = ({
  sourceBase,
  segments,
  activeSegmentId,
  filmstrip,
  mode,
  manualCutMode,
  exportSettings,
  isExporting,
  onSelectSegment,
  onPreviewSegment,
  onToggleClipSelected,
  onSelectAll,
  onRenameSegment,
  onDeleteSegment,
  onReorderSegments,
  onAddManualClip,
  onDeliveryChange,
  onOpenOptions,
  onExportSingleClip,
  onExportBatch,
  className,
}) => {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  const selectedClips = segments.filter((s) => s.selected);
  const allSelected = segments.length > 0 && selectedClips.length === segments.length;
  const isRemoveMiddle = mode === 'manual' && manualCutMode === 'remove-middle';
  const canMerge = !isRemoveMiddle && selectedClips.length > 1 && exportSettings.format === 'mp4';
  const isMergeActive = canMerge && exportSettings.deliveryMode === 'merge';
  const fmtUpper = exportSettings.format.toUpperCase();

  return (
    <aside
      className={
        className ??
        'w-[310px] shrink-0 bg-surface border-l border-border flex flex-col min-h-0'
      }
    >
      <div className="px-4 h-12 shrink-0 flex items-center justify-between gap-2">
        <h2 className="h tabular-nums">
          {isRemoveMiddle ? 'Cutting this out' : `${segments.length} ${segments.length === 1 ? 'clip' : 'clips'}`}
          {!isRemoveMiddle && !allSelected && <span className="hint font-medium"> {selectedClips.length} picked</span>}
        </h2>
        <div className="flex items-center gap-1">
          {!isRemoveMiddle && !allSelected && (
            <button type="button" onClick={() => onSelectAll(true)} className="btn">Pick all</button>
          )}
          {mode === 'manual' && !isRemoveMiddle && (
            <button type="button" onClick={onAddManualClip} className="btn">
              <Plus className="w-4 h-4" strokeWidth={3} />
              <span>Add</span>
            </button>
          )}
        </div>
      </div>

      {canMerge && (
        <div className="px-4 pb-3">
          <div className="opts grid-cols-2" role="group" aria-label="Save as">
            <button type="button" className="opt" aria-pressed={!isMergeActive} onClick={() => onDeliveryChange('individual')}>Separate clips</button>
            <button type="button" className="opt" aria-pressed={isMergeActive} onClick={() => onDeliveryChange('merge')}>One video</button>
          </div>
        </div>
      )}

      {/* Scrollable Draggable Segment List */}
      <div className="flex-1 overflow-y-auto studio-scroll px-2.5 pb-2.5 space-y-1.5">
        {segments.map((seg, index) => {
          const isActive = seg.id === activeSegmentId;
          const thumb = seg.thumbnail || findNearestThumbnail(filmstrip, seg.startTime + 0.25);
          const clipDur = Math.max(0, seg.endTime - seg.startTime);
          const isDropTarget = dropIndex === index && dragIndex !== null && dragIndex !== index;

          return (
            <div
              key={seg.id}
              draggable={segments.length > 1 && !isRemoveMiddle}
              onDragStart={() => setDragIndex(index)}
              onDragOver={(e) => {
                if (dragIndex === null) return;
                e.preventDefault();
                setDropIndex(index);
              }}
              onDragLeave={() => {
                if (dropIndex === index) setDropIndex(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== index) {
                  onReorderSegments(dragIndex, index);
                }
                setDragIndex(null);
                setDropIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDropIndex(null);
              }}
              onClick={() => onSelectSegment(seg.id)}
              data-on={isActive}
              style={{ '--c': `var(--clip-${index % 5})`, '--on-c': `var(--on-clip-${index % 5})` } as React.CSSProperties}
              className={`clip group/clip rounded-[16px] overflow-hidden cursor-pointer ${
                isDropTarget ? 'translate-y-1.5' : ''
              } ${seg.selected ? '' : 'opacity-60'}`}
            >
              <div className="flex items-stretch">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPreviewSegment(seg);
                  }}
                  aria-label={`Play ${seg.label}`}
                  className="relative w-[84px] h-[56px] overflow-hidden bg-[#0e1233] shrink-0 group cursor-pointer"
                >
                  {thumb && <img src={thumb} alt="" className="w-full h-full object-cover" />}
                  <span className="absolute inset-0 flex items-center justify-center">
                    <svg viewBox="0 0 34 28" className="w-5 h-4 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" aria-hidden="true">
                      <path d="M4 1 32 14 4 27Z" fill="#fff" stroke="#0e1233" strokeOpacity=".35" strokeWidth="1" />
                    </svg>
                  </span>
                </button>

                <div className="flex-1 min-w-0 pl-3 py-1.5 flex flex-col justify-center">
                  {renaming === seg.id ? (
                    <input
                      type="text"
                      autoFocus
                      value={seg.label}
                      onFocus={(e) => e.target.select()}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onRenameSegment(seg.id, e.target.value)}
                      onBlur={() => setRenaming(null)}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === 'Enter' || e.key === 'Escape') setRenaming(null);
                      }}
                      aria-label={`Clip ${index + 1} file name`}
                      className="w-full h-6 bg-transparent text-[14px] font-bold underline underline-offset-4 focus:outline-none"
                    />
                  ) : (
                    <span className="h-6 leading-6 text-[14px] font-bold truncate" title={seg.label}>
                      {clipName(seg.label, index, sourceBase)}
                    </span>
                  )}
                  <span className="text-[13px] font-medium tabular-nums opacity-90">
                    {plainLength(clipDur)}, from {plainTime(seg.startTime)}
                  </span>
                </div>

                <Menu
                  label={`More for clip ${index + 1}`}
                  className="cbtn w-8 !h-auto self-stretch"
                  items={[
                    { label: 'Rename', icon: <Pencil className="w-4 h-4" />, onSelect: () => setTimeout(() => setRenaming(seg.id)) },
                    !isRemoveMiddle && {
                      label: `Download only this`,
                      icon: <Download className="w-4 h-4" />,
                      disabled: isExporting,
                      onSelect: () => onExportSingleClip(seg),
                    },
                    segments.length > 1 && !isRemoveMiddle && {
                      label: 'Move up',
                      icon: <ArrowUp className="w-4 h-4" />,
                      disabled: index === 0,
                      onSelect: () => onReorderSegments(index, index - 1),
                    },
                    segments.length > 1 && !isRemoveMiddle && {
                      label: 'Move down',
                      icon: <ArrowDown className="w-4 h-4" />,
                      disabled: index === segments.length - 1,
                      onSelect: () => onReorderSegments(index, index + 1),
                    },
                    segments.length > 1 && {
                      label: 'Delete',
                      icon: <Trash2 className="w-4 h-4" />,
                      danger: true,
                      onSelect: () => onDeleteSegment(seg.id),
                    },
                  ]}
                />

                {!isRemoveMiddle && (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={seg.selected}
                    aria-label={`Include ${seg.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleClipSelected(seg.id);
                    }}
                    className="w-9 pr-1.5 shrink-0 flex items-center justify-center cursor-pointer"
                  >
                    <span className="tick w-5 h-5 rounded-[6px] flex items-center justify-center" data-on={seg.selected}>
                      {seg.selected && <Check className="w-3.5 h-3.5" strokeWidth={4} />}
                    </span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="p-2.5 pt-1">
        <button type="button" onClick={onOpenOptions} className="opt-line !mt-0 mb-1">
          <span>
            {fmtUpper}, {exportSettings.resolution === 'original' ? 'original size' : `${exportSettings.resolution}p`}
            {!isMergeActive && selectedClips.length > 1 && !isRemoveMiddle ? ', in a zip' : ''}
          </span>
          <b>Change</b>
        </button>
        <button
          type="button"
          onClick={onExportBatch}
          disabled={selectedClips.length === 0 || isExporting}
          className="cta w-full"
        >
          <Download className="w-[18px] h-[18px]" strokeWidth={2.5} />
          <span>
            {isRemoveMiddle
              ? 'Download video'
              : isMergeActive
                ? 'Download as one video'
                : selectedClips.length > 1
                  ? `Download ${selectedClips.length} clips`
                  : 'Download clip'}
          </span>
        </button>
      </div>
    </aside>
  );
};
