import { useEffect, useState } from 'react';

function formatStoryTime(date) {
  if (!date) {
    return '--:--';
  }
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: undefined,
    timeZone: 'UTC'
  }).format(date);
}

function formatRealTime(date) {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).format(date);
}

export default function Clock({ storyTime, day }) {
  const [realNow, setRealNow] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => setRealNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-slate-900/60 px-4 py-3 shadow-lg">
      <div className="flex-1">
        <p className="text-xs uppercase tracking-[0.3rem] text-slate-400/70">
          Story Time
        </p>
        <p className="font-display text-3xl text-white">{formatStoryTime(storyTime)}</p>
        <p className="text-xs text-slate-300/70">
          Day {day ?? '—'} of the Unexpected Journey
        </p>
      </div>
      <div className="flex flex-col items-end text-xs text-slate-300/60">
        <span className="uppercase tracking-[0.3rem]">Real Time</span>
        <span className="text-sm font-medium text-slate-200">{formatRealTime(realNow)}</span>
      </div>
    </div>
  );
}
