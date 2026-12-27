import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, MoreHorizontal } from 'lucide-react';

export interface MenuItem {
  label: string;
  icon?: React.ReactNode;
  hint?: string;
  checked?: boolean;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

/** One "more" button instead of a row of icons. Arrow keys, Home, End and Escape work. */
export const Menu: React.FC<{
  label: string;
  items: Array<MenuItem | false | null | undefined>;
  className?: string;
  children?: React.ReactNode;
}> = ({ label, items, className = 'ibtn', children }) => {
  const list = items.filter(Boolean) as MenuItem[];
  const [pos, setPos] = useState<React.CSSProperties | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const id = useId();
  const open = pos !== null;

  const show = () => {
    const r = btn.current!.getBoundingClientRect();
    const h = list.length * 40 + 12;
    const up = r.bottom + h + 8 > window.innerHeight && r.top > h;
    setPos({
      right: Math.max(8, window.innerWidth - r.right),
      ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
    });
  };
  const close = (focus = true) => {
    setPos(null);
    if (focus) btn.current?.focus();
  };

  // A button near the left edge would push the menu off the screen.
  useLayoutEffect(() => {
    if (pop.current && pop.current.getBoundingClientRect().left < 8) {
      setPos((p) => p && { ...p, right: 'auto', left: 8 });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    pop.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const away = (e: PointerEvent) => {
      if (!pop.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) close(false);
    };
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  }, [open]);

  const onKey = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    e.nativeEvent.stopImmediatePropagation();
    const all = [...(pop.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const go = (n: number) => {
      e.preventDefault();
      all[(n + all.length) % all.length]?.focus();
    };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(all.length - 1);
    else if (e.key === 'Escape') close();
    else if (e.key === 'Tab') close();
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className={className}
        onClick={(e) => {
          e.stopPropagation();
          if (open) close();
          else show();
        }}
      >
        {children ?? <MoreHorizontal className="w-5 h-5" strokeWidth={2.5} />}
      </button>
      {open &&
        createPortal(
          <div ref={pop} id={id} role="menu" aria-label={label} className="menu" style={pos!} onKeyDown={onKey} onClick={(e) => e.stopPropagation()}>
            {list.map((m) => (
              <button
                key={m.label}
                type="button"
                role={m.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
                aria-checked={m.checked}
                disabled={m.disabled}
                data-danger={m.danger}
                onClick={() => {
                  close();
                  m.onSelect();
                }}
              >
                {m.icon}
                <span>{m.label}</span>
                {m.checked ? <Check className="w-4 h-4 ml-auto" strokeWidth={3} /> : m.hint ? <small>{m.hint}</small> : null}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
};
