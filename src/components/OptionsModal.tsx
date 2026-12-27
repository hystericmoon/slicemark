import React from 'react';
import { useDialog } from './useDialog';

export const OptionsModal: React.FC<{ onClose: () => void; children: React.ReactNode }> = ({ onClose, children }) => {
  const panelRef = useDialog(true, onClose);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="options-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-overlay/70 flex items-center justify-center p-4"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="dlg !p-0 w-full max-w-[400px] max-h-[86dvh] flex flex-col overflow-hidden"
      >
        <div className="pl-6 pr-4 pt-5 pb-1 flex items-center justify-between gap-4 shrink-0">
          <h2 id="options-title" className="dlg-h">Save options</h2>
          <button type="button" onClick={onClose} className="btn">Done</button>
        </div>
        <div className="px-2 pb-3 min-h-0 flex flex-col">{children}</div>
      </div>
    </div>
  );
};
