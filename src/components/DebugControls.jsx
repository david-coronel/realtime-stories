import { useMemo } from 'react';

const SPEED_OPTIONS = [0.25, 0.5, 1, 2, 5, 10, 30, 60];
const SHIFT_OPTIONS = [-120, -60, -15, -5, 5, 15, 60, 120];

function formatShiftLabel(minutes) {
  const sign = minutes > 0 ? '+' : '-';
  const magnitude = Math.abs(minutes);
  if (magnitude % 60 === 0 && magnitude >= 60) {
    return `${sign}${magnitude / 60}h`;
  }
  return `${sign}${magnitude}m`;
}

function ControlButton({ children, disabled, onClick, title }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={title}
      className="rounded border border-white/10 bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-accent/60 hover:text-accent disabled:border-white/5 disabled:text-slate-500 disabled:hover:text-slate-500"
    >
      {children}
    </button>
  );
}

export default function DebugControls({
  enabled,
  onToggle,
  onShiftMinutes,
  onJumpToEvent,
  events,
  currentEventId,
  multiplier,
  onMultiplierChange,
  paused,
  onTogglePause,
  isReady
}) {
  const eventIndex = useMemo(
    () => events.findIndex((event) => event.id === currentEventId),
    [events, currentEventId]
  );
  const currentEvent = eventIndex >= 0 ? events[eventIndex] : null;
  const prevEvent = eventIndex > 0 ? events[eventIndex - 1] : null;
  const nextEvent =
    eventIndex >= 0 && eventIndex < events.length - 1 ? events[eventIndex + 1] : null;

  return (
    <div className="pointer-events-none fixed bottom-5 left-5 z-50 flex flex-col items-start gap-3">
      <button
        type="button"
        onClick={isReady ? onToggle : undefined}
        disabled={!isReady}
        className="pointer-events-auto rounded-full border border-accent/40 bg-accent/15 px-4 py-2 text-sm font-semibold text-accent shadow-glow transition hover:border-accent/80 hover:bg-accent/30 disabled:border-white/10 disabled:bg-slate-800/70 disabled:text-slate-500"
      >
        {enabled ? 'Debug · ON' : 'Enable Debug'}
      </button>

      {enabled && (
        <div className="pointer-events-auto w-72 space-y-3 rounded-2xl border border-accent/40 bg-slate-950/90 p-4 text-xs text-slate-200 shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.25rem] text-accent/80">
            <span>Story Debugger</span>
            <button
              type="button"
              onClick={onToggle}
              className="rounded px-2 py-1 text-[10px] font-semibold text-accent/80 transition hover:bg-accent/10"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {SHIFT_OPTIONS.map((minutes) => (
              <ControlButton
                key={minutes}
                onClick={() => onShiftMinutes(minutes)}
                title={`Shift story clock by ${minutes > 0 ? '+' : ''}${minutes} minutes`}
              >
                {formatShiftLabel(minutes)}
              </ControlButton>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <ControlButton
              disabled={!prevEvent}
              onClick={() => prevEvent && onJumpToEvent(prevEvent.id)}
              title={
                prevEvent ? `Jump to ${prevEvent.time} · ${prevEvent.event}` : 'No previous event'
              }
            >
              ← Prev
            </ControlButton>
            <ControlButton
              disabled={!nextEvent}
              onClick={() => nextEvent && onJumpToEvent(nextEvent.id)}
              title={
                nextEvent ? `Jump to ${nextEvent.time} · ${nextEvent.event}` : 'No next event'
              }
            >
              Next →
            </ControlButton>
          </div>

          <div className="flex items-center gap-2 rounded border border-white/10 bg-slate-900/70 p-2">
            <span className="text-[11px] uppercase tracking-[0.2rem] text-slate-400/70">
              Speed
            </span>
            <select
              className="flex-1 rounded border border-white/10 bg-slate-950/80 px-2 py-1 text-xs text-slate-200 focus:border-accent/80 focus:outline-none focus:ring-1 focus:ring-accent/60"
              value={String(multiplier)}
              onChange={(event) => onMultiplierChange(Number(event.target.value))}
            >
              {SPEED_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}x
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onTogglePause}
              className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
                paused
                  ? 'border border-white/20 bg-red-500/20 text-red-200'
                  : 'border border-white/20 bg-slate-800/60 text-slate-200 hover:border-accent/60 hover:text-accent'
              }`}
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
          </div>

          <div className="rounded border border-white/5 bg-slate-900/60 px-3 py-2 text-[11px] text-slate-300/80">
            <p className="font-medium uppercase tracking-[0.2rem] text-slate-400/60">Current</p>
            <p className="mt-1 text-slate-200">
              {currentEvent
                ? `${currentEvent.time} · ${currentEvent.event}`
                : 'No event selected'}
            </p>
            <p className="text-slate-400/70">
              Use query `?debug` in the URL to auto-enable this panel.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
