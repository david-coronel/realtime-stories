import { useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

function formatTimeUTC(timestamp) {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC'
  }).format(timestamp);
}

function CharacterAvatar({ character }) {
  const initial = character?.name?.[0] ?? '?';
  return (
    <div className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-slate-800/80 text-sm font-medium text-slate-100">
      {initial}
    </div>
  );
}

export default function Timeline({ events, currentEventId, characterMap, loading }) {
  const refMap = useRef({});
  const activeIndex = useMemo(
    () => events.findIndex((event) => event.id === currentEventId),
    [events, currentEventId]
  );

  useEffect(() => {
    if (!currentEventId) {
      return;
    }
    const node = refMap.current[currentEventId];
    if (node) {
      node.scrollIntoView({
        behavior: 'smooth',
        block: 'center'
      });
    }
  }, [currentEventId, activeIndex]);

  return (
    <section className="relative flex min-h-[220px] flex-col overflow-hidden rounded-3xl border border-white/10 bg-slate-900/70 backdrop-blur">
      <header className="flex items-center justify-between border-b border-white/5 px-6 py-4">
        <h3 className="font-display text-xl text-white">Event Timeline</h3>
        <span className="text-xs uppercase tracking-[0.25rem] text-slate-300/60">
          Chapter 1 Feed
        </span>
      </header>

      <div className="relative flex-1 overflow-y-auto px-6 py-4 pr-4">
        <div className="absolute left-10 top-0 bottom-0 hidden w-px bg-gradient-to-b from-accent/50 via-accent/10 to-transparent lg:block" />

        {loading ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-300/70">
            Syncing with Red Book...
          </div>
        ) : events.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-300/70">
            No events in the stream yet.
          </div>
        ) : (
          <ul className="space-y-3">
            <AnimatePresence initial={false}>
              {events.map((event) => {
                const isActive = event.id === currentEventId;
                const isCanonical = event.canonical;
                const isLiveGenerated = Boolean(event.generated);
                const characters = (event.characters ?? []).map((id) => characterMap[id]).filter(Boolean);

                return (
                  <motion.li
                    key={event.id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -16 }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                  >
                    <article
                      ref={(node) => {
                        if (node) {
                          refMap.current[event.id] = node;
                        }
                      }}
                      className={cn(
                        'relative flex flex-col gap-3 rounded-2xl border px-4 py-3 transition duration-300 sm:flex-row sm:items-center',
                        isCanonical ? 'border-accent/60' : 'border-white/10',
                        isActive
                          ? 'bg-gradient-to-r from-accent/25 via-accent/10 to-transparent shadow-glow'
                          : isLiveGenerated
                            ? 'bg-slate-800/70 border-accent/40 shadow-glow'
                            : 'bg-slate-800/30 hover:bg-slate-800/60'
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={cn(
                            'flex h-12 w-12 flex-col items-center justify-center rounded-full border text-xs font-medium uppercase tracking-wide',
                            isCanonical
                              ? 'border-accent/60 bg-accent/20 text-accent'
                              : 'border-slate-600/60 bg-slate-700/40 text-slate-300'
                          )}
                        >
                          <span className="text-sm">
                            {String(event.day ?? 1).padStart(2, '0')}
                          </span>
                          <span>{formatTimeUTC(event.storyDate ?? event.storyTs)}</span>
                        </div>
                        <div>
                          <h4 className="font-display text-base text-slate-100">{event.event}</h4>
                          <p className="flex items-center gap-2 text-xs uppercase tracking-[0.25rem] text-slate-400/70">
                            {isCanonical ? 'Canonical' : 'Generated'}
                            {isLiveGenerated && (
                              <span className="rounded-full border border-accent/40 bg-accent/15 px-2 py-0.5 text-[10px] font-semibold tracking-[0.2rem] text-accent">
                                AI LIVE
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      {characters.length > 0 && (
                        <div className="ml-auto flex flex-wrap items-center gap-2">
                          {characters.map((character) => (
                            <CharacterAvatar key={character.id} character={character} />
                          ))}
                        </div>
                      )}
                    </article>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </section>
  );
}
