import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

/** Everything most people don't need every time. Says so when something inside is switched on. */
export const More: React.FC<{ label?: string; changed?: number; children: React.ReactNode }> = ({
  label = 'More',
  changed = 0,
  children,
}) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="more">
      <button type="button" className="more-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <span>{label}</span>
        {changed > 0 && <small>{changed} on</small>}
        <ChevronDown className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
      </button>
      <div id={id} hidden={!open} className="more-body">
        {open && children}
      </div>
    </div>
  );
};
