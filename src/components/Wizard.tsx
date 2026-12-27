import React, { useRef } from 'react';
import { ArrowLeft } from 'lucide-react';

export type Step = 'trim' | 'framing' | 'overlay' | 'export';

export const STEPS: ReadonlyArray<{ id: Step; label: string; title: string; optional?: boolean }> = [
  { id: 'trim', label: 'Cut', title: 'Slice it up' },
  { id: 'framing', label: 'Look', title: 'Make it look right', optional: true },
  { id: 'overlay', label: 'Extras', title: 'Add some extras', optional: true },
  { id: 'export', label: 'Save', title: 'Grab your clips' },
];

/**
 * Four steps, in order for people who want a hand, but never locked: every step can be
 * opened at any time and the clips can be saved from the start.
 */
export const Wizard: React.FC<{
  step: Step;
  onStep: (s: Step) => void;
  /** The phone has the steps in its bottom bar already. */
  hideSteps?: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ step, onStep, hideSteps, className, children }) => {
  const i = STEPS.findIndex((s) => s.id === step);
  const now = STEPS[i];
  const next = STEPS[i + 1];
  const prev = STEPS[i - 1];
  const panel = useRef<HTMLElement>(null);

  // The button just pressed may be gone in the next step, so move focus to the step itself.
  const go = (id: Step) => {
    onStep(id);
    panel.current?.focus({ preventScroll: true });
  };

  return (
    <section ref={panel} tabIndex={-1} aria-label={`Step ${i + 1} of ${STEPS.length}: ${now.title}`} className={`outline-none ${className ?? ''}`}>
      {!hideSteps && (
        <>
          <nav aria-label="Steps" className="steps">
            {STEPS.map((s, n) => (
              <button key={s.id} type="button" aria-current={s.id === step ? 'step' : undefined} data-past={n < i} onClick={() => onStep(s.id)}>
                {s.label}
              </button>
            ))}
          </nav>
          <div className="px-4 pt-4 flex items-baseline justify-between gap-3">
            <h2 className="dlg-h">{now.title}</h2>
            {now.optional && <span className="hint">Optional</span>}
          </div>
        </>
      )}

      <div className="flex-1 min-h-0 flex flex-col">{children}</div>

      {next && (
        <div className="p-2.5 pt-1 shrink-0">
          {next.id !== 'export' && (
            <button type="button" onClick={() => go('export')} className="opt-line !mt-0 mb-1">
              <b>Skip to save</b>
            </button>
          )}
          <div className="flex gap-1.5">
            {prev && (
              <button type="button" onClick={() => go(prev.id)} aria-label={`Back to ${prev.label}`} title="Back" className="btn !min-h-[44px]">
                <ArrowLeft className="w-[18px] h-[18px]" strokeWidth={2.5} />
              </button>
            )}
            <button type="button" onClick={() => go(next.id)} className="cta flex-1">
              Next: {next.label}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
