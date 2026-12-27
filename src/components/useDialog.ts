import { useEffect, useRef } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Dialog keyboard behaviour: focus moves in on open, Tab stays inside, Escape closes,
 * and focus returns to the opener on close. Put the ref on the panel and give it tabIndex={-1}.
 */
export function useDialog(open: boolean, onClose: () => void, canClose = true) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef({ onClose, canClose });
  latest.current = { onClose, canClose };

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      const panel = ref.current;
      if (!panel) return;

      if (e.key === 'Escape') {
        if (!latest.current.canClose) return;
        e.preventDefault();
        latest.current.onClose();
        return;
      }

      // Keep the app's global Space shortcut from swallowing button presses in the dialog.
      if (e.code === 'Space' && panel.contains(e.target as Node)) {
        e.stopPropagation();
        return;
      }

      if (e.key !== 'Tab') return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = items[0] ?? panel;
      const last = items[items.length - 1] ?? panel;
      const active = document.activeElement;
      const outside = !panel.contains(active);
      if (e.shiftKey && (outside || active === first || active === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (outside || active === last)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (opener?.isConnected) opener.focus();
    };
  }, [open]);

  // If the focused control disappears (e.g. export finishes), pull focus back into the panel.
  useEffect(() => {
    if (open && ref.current && !ref.current.contains(document.activeElement)) {
      ref.current.focus();
    }
  });

  return ref;
}
