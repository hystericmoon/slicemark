import React from 'react';
import { useDialog } from './useDialog';

export const LeaveModal: React.FC<{ onStay: () => void; onLeave: () => void }> = ({
  onStay,
  onLeave,
}) => {
  const panelRef = useDialog(true, onStay);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-modal-title"
      aria-describedby="leave-modal-text"
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
    >
      <div ref={panelRef} tabIndex={-1} className="dlg w-full max-w-md">
        <h2 id="leave-modal-title" className="dlg-h">
          Leave this video?
        </h2>
        <p id="leave-modal-text" className="hint mt-2">
          Your cuts and changes will be lost. The video on your device stays as it is.
        </p>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button type="button" onClick={onStay} className="btn !min-h-[44px]">
            Keep editing
          </button>
          <button type="button" onClick={onLeave} className="cta">
            Leave
          </button>
        </div>
      </div>
    </div>
  );
};
