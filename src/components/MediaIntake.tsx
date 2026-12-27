import React, { useState } from 'react';
import { AlertCircle, History, Upload } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface MediaIntakeProps {
  onSelectFile: (file: File) => void;
  error: string | null;
  historyCount?: number;
  onOpenHistory?: () => void;
}

export const MediaIntake: React.FC<MediaIntakeProps> = ({
  onSelectFile,
  error,
  historyCount = 0,
  onOpenHistory,
}) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onSelectFile(file);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectFile(file);
    }
    e.target.value = '';
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="drop flex-1 min-h-0 overflow-auto px-5 lg:px-14 pb-6 grid lg:grid-cols-[1.15fr_1fr] items-center gap-8 text-[color:var(--on-ground)]"
      data-drag={isDragging}
    >
      <div className="order-2 lg:order-1 max-w-[640px]">
        <h1 className="font-black tracking-[-0.035em] leading-[.95] text-[clamp(40px,5vw,72px)] text-balance">
          {isDragging ? 'Let go!' : 'Drop a video. Get clips.'}
        </h1>
        <p className="mt-5 text-[17px] lg:text-[18px] font-semibold leading-snug max-w-[30em]">
          Slicemark cuts it into even pieces, right here in your browser. Nothing gets uploaded.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-2">
          <label className="h-12 px-5 rounded-full bg-[var(--on-ground)] text-[color:var(--ground)] text-[16px] font-extrabold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap hover:scale-[1.03] transition-transform focus-within:outline-3 focus-within:outline-[var(--on-ground)] focus-within:outline-offset-4">
            <Upload className="w-5 h-5" strokeWidth={2.5} />
            <span>Pick a video</span>
            <input type="file" accept="video/*" onChange={handleFileInput} className="sr-only" />
          </label>
          {historyCount > 0 && onOpenHistory && (
            <button type="button" onClick={onOpenHistory} className="gbtn !min-h-[48px]">
              <History className="w-5 h-5" />
              <span>History ({historyCount})</span>
            </button>
          )}
          <PWAInstallButton />
        </div>
        <p className="mt-5 text-[15px] font-semibold">MP4, WebM or MOV</p>
        {error && (
          <div role="alert" className="mt-5 max-w-md rounded-[20px] bg-white text-[#a8121c] px-5 py-4 text-[16px] font-bold flex items-center gap-3">
            <AlertCircle className="w-6 h-6 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      <svg viewBox="-6 -14 112 128" className="mark order-1 lg:order-2 w-[190px] lg:w-full max-w-[400px] lg:justify-self-end" aria-hidden="true">
        <path className="whole" d="M24 0H76C87.91 0 97.8 8.68 99.68 20.06L38 32L100 50V76C100 89.26 89.26 100 76 100H24C12.09 100 2.2 91.32 0.32 79.94L62 68L0 50V24C0 10.74 10.74 0 24 0Z" fill="currentColor" />
        <path className="top" d="M24 0H76C87.91 0 97.8 8.68 99.68 20.06L38 32L61.1 38.7 61 48 19.5 55.7 0 50V24C0 10.74 10.74 0 24 0Z" fill="currentColor" />
        <path className="bot" d="M61.1 38.7 100 50V76C100 89.26 89.26 100 76 100H24C12.09 100 2.2 91.32 0.32 79.94L62 68L19.5 55.7 61 48Z" fill="currentColor" />
      </svg>
    </div>
  );
};
