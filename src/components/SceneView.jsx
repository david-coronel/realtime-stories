import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

const fallbackImage =
  'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1600&q=80';

function formatTime(date) {
  if (!date) {
    return '--:--';
  }

  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC'
  }).format(date);
}

const AVAILABLE_RATIOS = [
  { label: '1:1', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:2', value: 3 / 2 },
  { label: '16:9', value: 16 / 9 },
  { label: '21:9', value: 21 / 9 }
];

function pickNearestRatio(value) {
  let best = AVAILABLE_RATIOS[0];
  let smallestDelta = Math.abs(value - best.value);
  for (let index = 1; index < AVAILABLE_RATIOS.length; index += 1) {
    const candidate = AVAILABLE_RATIOS[index];
    const delta = Math.abs(value - candidate.value);
    if (delta < smallestDelta) {
      smallestDelta = delta;
      best = candidate;
    }
  }
  return best.label;
}

export default function SceneView({
  currentEvent,
  loading,
  day,
  storyTime,
  activeCharacters = [],
  onViewportRatioChange
}) {
  const quote = currentEvent?.quote;
  const isCanonical = currentEvent?.canonical;
  const hasCompanions = activeCharacters.length > 0;
  const containerRef = useRef(null);
  const lastRatioRef = useRef(null);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof onViewportRatioChange !== 'function') {
      return undefined;
    }

    const compute = (width, height) => {
      if (!width || !height) {
        return;
      }
      const ratio = pickNearestRatio(width / height);
      if (lastRatioRef.current !== ratio) {
        lastRatioRef.current = ratio;
        onViewportRatioChange(ratio);
      }
    };

    const observer = new ResizeObserver((entries) => {
      entries.forEach((entry) => {
        const { width, height } = entry.contentRect;
        compute(width, height);
      });
    });

    observer.observe(node);

    const rect = node.getBoundingClientRect();
    compute(rect.width, rect.height);

    return () => {
      observer.disconnect();
    };
  }, [onViewportRatioChange]);

  return (
    <section
      ref={containerRef}
      className="relative flex min-h-[320px] flex-1 overflow-hidden rounded-3xl border border-white/10 bg-slate-900/50 shadow-glow backdrop-blur"
    >
      <div className="absolute inset-0">
        <img
          src={currentEvent?.imageUrl ?? fallbackImage}
          alt={currentEvent?.event ?? 'Story scene'}
          className="h-full w-full object-cover opacity-60"
        />
        <div className="absolute inset-0 bg-gradient-to-tr from-slate-950/70 via-slate-900/55 to-slate-900/15" />
      </div>

      <div className="relative z-10 flex w-full flex-col gap-6 p-6 sm:p-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentEvent?.id ?? (loading ? 'loading' : 'empty')}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="flex flex-wrap items-center justify-between gap-4"
          >
            <div>
              <p className="text-xs uppercase tracking-[0.35rem] text-slate-300/60">
                {isCanonical ? 'Canonical Moment' : 'Generated Beat'}
              </p>
              <h2 className="mt-2 font-display text-2xl text-white sm:text-3xl">
                {loading ? 'Calibrating the tale...' : currentEvent?.event ?? 'Awaiting next scene'}
              </h2>
            </div>
            <div className="rounded-full border border-white/10 bg-slate-900/70 px-4 py-2 text-sm text-slate-200">
              Day {day ?? '—'} · {formatTime(storyTime)} story time
            </div>
          </motion.div>
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {quote && (
            <motion.blockquote
              key={currentEvent.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              className="relative max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60 px-6 py-4 text-lg font-light text-slate-100 shadow-inner"
            >
              <span className="pointer-events-none absolute -left-10 top-0 text-6xl font-display text-accent/10">
                “
              </span>
              {quote}
            </motion.blockquote>
          )}
        </AnimatePresence>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2 text-sm text-slate-300/80">
            {hasCompanions ? (
              <>
                <span>Featuring</span>
                {activeCharacters.map((character) => (
                  <span
                    key={character.id}
                    className="rounded-full border border-white/10 bg-slate-900/60 px-3 py-1 text-slate-200"
                  >
                    {character.name}
                  </span>
                ))}
              </>
            ) : (
              <p>No companions present in this beat.</p>
            )}
          </div>

          <div className="rounded-full border border-white/10 bg-slate-900/60 px-4 py-2 text-xs uppercase tracking-[0.3rem] text-slate-300/60">
            {currentEvent?.provider === 'openrouter' ? 'AI Generated Beat' : 'Live Beat'}
          </div>
        </div>
      </div>
    </section>
  );
}
