import React from 'react';
import { X } from 'lucide-react';
import { useDialog } from './useDialog';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: Array<{ keys: string[]; action: string }> = [
  { keys: ['Space'], action: 'Play or pause' },
  { keys: ['S'], action: 'Cut where you are' },
  { keys: ['I'], action: 'Start this clip here' },
  { keys: ['O'], action: 'End this clip here' },
  { keys: ['←', '→'], action: 'Back or forward one frame' },
  { keys: ['Shift', '← / →'], action: 'Back or forward one second' },
  { keys: ['L'], action: 'Repeat this clip on or off' },
  { keys: ['M'], action: 'Sound on or off' },
  { keys: ['Ctrl / ⌘', 'Z'], action: 'Undo' },
  { keys: ['Ctrl / ⌘', 'Shift', 'Z'], action: 'Redo' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  const panelRef = useDialog(open, onClose);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="dlg w-full max-w-md max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 id="shortcuts-title" className="dlg-h">
            Keyboard shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="ibtn"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-1">
          {SHORTCUTS.map((item) => (
            <div
              key={item.action}
              className="row min-h-9"
            >
              <span>{item.action}</span>
              <div className="flex items-center gap-1 shrink-0">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="card !px-2 !py-1 font-sans text-[13px] font-bold"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
