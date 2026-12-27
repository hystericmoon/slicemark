import React, { useEffect, useState } from 'react';
import { clearLastJob, loadLastJob, saveLastJob, type LastJob } from '../utils/lastJob';

/**
 * Shown once a job is done. Ticked at first, so the job is remembered as soon as this appears.
 * Unticking puts back whatever was remembered before.
 */
export const RememberJob: React.FC<{ job: LastJob }> = ({ job }) => {
  const [previous] = useState(loadLastJob);
  const [on, setOn] = useState(true);

  useEffect(() => {
    if (on) saveLastJob(job);
    else if (previous) saveLastJob(previous);
    else clearLastJob();
  }, [on, job, previous]);

  return (
    <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => setOn(e.target.checked)}
        className="w-6 h-6 shrink-0 accent-[#2b46ff] cursor-pointer"
      />
      <span className="min-w-0">
        <b className="block text-[15px] font-bold leading-tight">Remember this for next time</b>
        <span className="hint block">It’ll be one tap on the first screen</span>
      </span>
    </label>
  );
};
