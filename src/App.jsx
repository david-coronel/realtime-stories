import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SceneView from './components/SceneView.jsx';
import Timeline from './components/Timeline.jsx';
import CharacterPanel from './components/CharacterPanel.jsx';
import LocationPanel from './components/LocationPanel.jsx';
import Clock from './components/Clock.jsx';
import DebugControls from './components/DebugControls.jsx';
import { buildStoryDate, computeStoryDay, decomposeStoryTimestamp } from './utils/storyTime.js';
import { generateEventForMinute } from './services/eventGenerator.js';
import { generateSceneImage } from './services/imageGenerator.js';

const TICK_INTERVAL_MS = 60_000;

function groupCharactersById(characters) {
  return characters.reduce((acc, char) => {
    acc[char.id] = char;
    return acc;
  }, {});
}

async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Failed to load ${path} (${response.status})`);
  }
  return response.json();
}

export default function App() {
  const [events, setEvents] = useState([]);
  const [characters, setCharacters] = useState([]);
  const [locations, setLocations] = useState([]);
  const [currentStoryTime, setCurrentStoryTime] = useState(null);
  const [currentEvent, setCurrentEvent] = useState(null);
  const [currentEventIdOverride, setCurrentEventIdOverride] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastGeneratedEvent, setLastGeneratedEvent] = useState(null);
  const [sceneAspectRatio, setSceneAspectRatio] = useState('16:9');

  const anchorRef = useRef(null);
  const debugConfigRef = useRef({ multiplier: 1, paused: false });

  const characterMap = useMemo(() => groupCharactersById(characters), [characters]);
  const locationMap = useMemo(() => {
    return locations.reduce((acc, loc) => {
      acc[loc.id] = loc;
      return acc;
    }, {});
  }, [locations]);

  const [debugMode, setDebugMode] = useState(() => {
    if (typeof window === 'undefined') {
      return false;
    }
    return new URLSearchParams(window.location.search).has('debug');
  });
  const [debugPaused, setDebugPaused] = useState(false);
  const [debugMultiplier, setDebugMultiplier] = useState(1);
  const generatedMinutesRef = useRef(new Set());
  const lastGenerationMinuteRef = useRef(null);
  const eventsRef = useRef([]);
  const imageCacheRef = useRef(new Map());
  const objectUrlRef = useRef(new Map());

  const syncAnchorToStoryTime = (storyTimestamp) => {
    if (!anchorRef.current || !Number.isFinite(storyTimestamp)) {
      return;
    }
    anchorRef.current.storyStart = storyTimestamp;
    anchorRef.current.realStart = Date.now();
  };

  const currentMinuteKey = useMemo(() => {
    if (!currentStoryTime) {
      return null;
    }
    return Math.floor(currentStoryTime.getTime() / 60_000);
  }, [currentStoryTime]);

  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      try {
        setLoading(true);
        const [eventData, characterData, locationData] = await Promise.all([
          fetchJson('/data/events_ch1.json'),
          fetchJson('/data/characters.json'),
          fetchJson('/data/locations.json')
        ]);

        if (!isMounted) {
          return;
        }

        const enhancedEvents = eventData
          .map((event, index) => {
            const storyDate = buildStoryDate(event.day ?? 1, event.time);
            return {
              ...event,
              order: index,
              storyDate,
              storyTs: storyDate.getTime()
            };
          })
          .sort((a, b) => a.storyTs - b.storyTs);

        setEvents(enhancedEvents);
        setCharacters(characterData);
        setLocations(locationData);

        const firstEvent = enhancedEvents[0];
        if (firstEvent) {
          anchorRef.current = {
            storyStart: firstEvent.storyTs,
            realStart: Date.now()
          };
          setCurrentStoryTime(new Date(firstEvent.storyTs));
          setCurrentEvent(firstEvent);
        }
      } catch (err) {
        console.error(err);
        if (isMounted) {
          setError(err.message);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    eventsRef.current = events;
  }, [events]);

  useEffect(() => {
    return () => {
      objectUrlRef.current.forEach((url) => {
        if (url && url.startsWith('blob:')) {
          URL.revokeObjectURL(url);
        }
      });
      objectUrlRef.current.clear();
    };
  }, []);
  useEffect(() => {
    const cache = imageCacheRef.current;
    events.forEach((event) => {
      if (event?.imageUrl) {
        cache.set(event.id, event.imageUrl);
      }
    });
  }, [events]);

  useEffect(() => {
    debugConfigRef.current.multiplier = debugMultiplier;
  }, [debugMultiplier]);

  useEffect(() => {
    debugConfigRef.current.paused = debugPaused;
  }, [debugPaused]);

  const ensureEventImage = useCallback(
    async (event) => {
      if (!event) {
        return;
      }

      const cache = imageCacheRef.current;
      if (cache.get(event.id) === '__pending__') {
        return;
      }
      if (cache.has(event.id)) {
        return;
      }

      if (event.imageUrl) {
        cache.set(event.id, event.imageUrl);
        return;
      }

      cache.set(event.id, '__pending__');

      setEvents((prev) =>
        prev.map((item) =>
          item.id === event.id ? { ...item, imagePending: true } : item
        )
      );
       setCurrentEvent((prev) =>
         prev && prev.id === event.id ? { ...prev, imagePending: true } : prev
       );
       setLastGeneratedEvent((prev) =>
         prev && prev.id === event.id ? { ...prev, imagePending: true } : prev
       );

      const characterNames = (event.characters ?? [])
        .map((id) => characterMap[id]?.name)
        .filter(Boolean);
      const locationName = locationMap[event.location]?.name ?? 'Unknown location in Middle-earth';

      const payload = {
        title: event.event ?? 'Story beat',
        description: event.description ?? '',
        locationName,
        characterNames,
        quote: event.quote,
        aspectRatio: sceneAspectRatio
      };

      try {
        console.log('[Hobbit Live] Requesting Freepik image', {
          eventId: event.id,
          title: payload.title
        });
        const imageUrl = await generateSceneImage(payload);
        if (!imageUrl) {
          console.warn('[Hobbit Live] Freepik image generation returned no URL', {
            eventId: event.id
          });
          return;
        }

        const previousUrl = cache.get(event.id);
        cache.set(event.id, imageUrl);
        if (previousUrl && previousUrl.startsWith('blob:')) {
          URL.revokeObjectURL(previousUrl);
        }
        if (imageUrl.startsWith('blob:')) {
          objectUrlRef.current.set(event.id, imageUrl);
        }
        setEvents((prev) =>
          prev.map((item) =>
            item.id === event.id
              ? { ...item, imageUrl, imagePending: false }
              : item
          )
        );
        setLastGeneratedEvent((prev) =>
          prev && prev.id === event.id ? { ...prev, imageUrl, imagePending: false } : prev
        );
        setCurrentEvent((prev) =>
          prev && prev.id === event.id ? { ...prev, imageUrl, imagePending: false } : prev
        );
      } catch (error) {
        console.warn('[Hobbit Live] Failed to generate Freepik image', {
          eventId: event.id,
          error: error?.message ?? error
        });
        cache.delete(event.id);
        setEvents((prev) =>
          prev.map((item) =>
            item.id === event.id
              ? { ...item, imagePending: false }
              : item
          )
        );
        setCurrentEvent((prev) =>
          prev && prev.id === event.id ? { ...prev, imagePending: false } : prev
        );
        setLastGeneratedEvent((prev) =>
          prev && prev.id === event.id ? { ...prev, imagePending: false } : prev
        );
      }
    },
    [characterMap, locationMap, sceneAspectRatio]
  );

  useEffect(() => {
    if (currentMinuteKey === null) {
      return;
    }

    const snapshotEvents = eventsRef.current;
    if (!snapshotEvents.length || !characters.length || !locations.length) {
      return;
    }

    const roundedTimestamp = currentMinuteKey * 60_000;
    const currentMinute = currentMinuteKey;
    const previousMinute = lastGenerationMinuteRef.current;
    const alreadySeen = previousMinute === currentMinute;

    const { day: targetDay, time: targetTime } = decomposeStoryTimestamp(roundedTimestamp);
    const minuteKey = `${targetDay}-${targetTime}`;

    console.log('[Hobbit Live] Minute tick', {
      minuteKey,
      storyTimestamp: new Date(roundedTimestamp).toISOString(),
      alreadySeen
    });

    if (alreadySeen) {
      console.log('[Hobbit Live] Minute already processed in this tick, skipping generation', {
        minuteKey
      });
      return;
    }
    lastGenerationMinuteRef.current = currentMinute;

    const eventsAtMinute = snapshotEvents.filter(
      (event) => event.day === targetDay && event.time === targetTime
    );

    const hasCanonicalAtMinute = eventsAtMinute.some((event) => event.canonical);
    if (hasCanonicalAtMinute) {
      console.log('[Hobbit Live] Canonical event present for minute, no generation', {
        minuteKey
      });
      generatedMinutesRef.current.add(minuteKey);
      return;
    }

    if (eventsAtMinute.some((event) => event.generated)) {
      console.log('[Hobbit Live] Generated event already present for minute, skipping', {
        minuteKey
      });
      generatedMinutesRef.current.add(minuteKey);
      return;
    }

    const canonicalEvents = snapshotEvents
      .filter((event) => event.canonical)
      .sort((a, b) => a.storyTs - b.storyTs);

    let previousEvent = null;
    let nextEvent = null;

    for (let index = 0; index < canonicalEvents.length; index += 1) {
      const candidate = canonicalEvents[index];
      if (candidate.storyTs <= roundedTimestamp) {
        previousEvent = candidate;
      }
      if (candidate.storyTs > roundedTimestamp) {
        nextEvent = candidate;
        break;
      }
    }

    if (!previousEvent) {
      console.log('[Hobbit Live] No previous event before minute, generation skipped', {
        minuteKey
      });
      return;
    }

    const existing = snapshotEvents.find(
      (event) => !event.canonical && event.day === targetDay && event.time === targetTime
    );
    if (existing) {
      console.log('[Hobbit Live] Non-canonical event already present for minute, will not regenerate', {
        minuteKey,
        existingId: existing.id
      });
      generatedMinutesRef.current.add(minuteKey);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const generated = await generateEventForMinute({
          targetTimestamp: roundedTimestamp,
          previousEvent,
          nextEvent,
          characters,
          locations
        });

        console.log('[Hobbit Live] Minute generation completed', {
          cancelled,
          hasResult: Boolean(generated)
        });

        if (!cancelled && generated) {
          generatedMinutesRef.current.add(minuteKey);
          console.log('[Hobbit Live] Minute generation result', {
            id: generated.id,
            minuteKey,
            provider: generated.provider ?? 'fallback'
          });
          setEvents((prev) => {
            const index = prev.findIndex(
              (event) => event.day === generated.day && event.time === generated.time
            );
            const nextEvents = index >= 0 ? [...prev] : [...prev, generated];
            const targetIndex = index >= 0 ? index : nextEvents.length - 1;
            nextEvents[targetIndex] = { ...generated };

            console.log('[Hobbit Live] (setEvents) inserting minute beat', {
              lengthBefore: prev.length,
              lengthAfter: nextEvents.length,
              targetIndex,
              id: generated.id,
              day: generated.day,
              time: generated.time,
              title: generated.event,
              provider: generated.provider ?? 'fallback'
            });
            setLastGeneratedEvent(generated);
            nextEvents.sort((a, b) => a.storyTs - b.storyTs);
            return nextEvents;
          });
          setCurrentEvent(generated);
          setCurrentEventIdOverride(generated.id);
          ensureEventImage(generated);
        } else if (!cancelled) {
          generatedMinutesRef.current.delete(minuteKey);
        }
      } catch (generationError) {
        console.warn('Failed to generate minute event', generationError);
        generatedMinutesRef.current.delete(minuteKey);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentMinuteKey, characters, locations]);

  useEffect(() => {
    if (!anchorRef.current) {
      return undefined;
    }

    const updateStoryTime = () => {
      const anchor = anchorRef.current;
      if (!anchor) {
        return;
      }

      const { multiplier, paused } = debugConfigRef.current;
      if (debugMode && paused) {
        return;
      }

      const effectiveMultiplier = debugMode ? multiplier : 1;
      const now = Date.now();
      const elapsed = now - anchor.realStart;
      const storyTimestamp = anchor.storyStart + elapsed * effectiveMultiplier;
      setCurrentStoryTime(new Date(storyTimestamp));
    };

    updateStoryTime();
    const effectiveMultiplier = debugMode ? debugMultiplier : 1;
    const intervalDelay = debugMode
      ? Math.max(750, TICK_INTERVAL_MS / Math.max(effectiveMultiplier, 0.25))
      : TICK_INTERVAL_MS;
    const intervalId = setInterval(updateStoryTime, intervalDelay);

    return () => {
      clearInterval(intervalId);
    };
  }, [events.length, debugMode, debugMultiplier, debugPaused]);

  useEffect(() => {
    if (events.length === 0) {
      return;
    }

    let active = null;

    if (currentEventIdOverride) {
      active = events.find((event) => event.id === currentEventIdOverride) ?? null;
    }

    if (!active && currentStoryTime) {
      active = events.reduce((latest, event) => {
        if (event.storyTs <= currentStoryTime.getTime()) {
          return event;
        }
        return latest;
      }, events[0]);
    }

    if (!active) {
      active = events[0];
    }

    setCurrentEvent(active ?? null);

    if (!currentEventIdOverride && active) {
      setCurrentEventIdOverride(active.id);
    }
  }, [currentStoryTime, events, currentEventIdOverride]);

  useEffect(() => {
    if (currentEvent) {
      ensureEventImage(currentEvent);
    }
  }, [currentEvent, ensureEventImage]);

  const activeLocation = currentEvent ? locationMap[currentEvent.location] : null;
  const activeCharacterIds = currentEvent?.characters ?? [];

  const activeCharacters = activeCharacterIds.map((id) => characterMap[id]).filter(Boolean);
  const storyDay = currentStoryTime ? computeStoryDay(currentStoryTime) : null;
  const debugReady = events.length > 0 && Boolean(anchorRef.current);

  const handleShiftMinutes = (minutes) => {
    if (!anchorRef.current) {
      return;
    }
    const base =
      currentStoryTime?.getTime() ?? anchorRef.current?.storyStart ?? Date.now();
    const target = base + minutes * 60_000;
    syncAnchorToStoryTime(target);
    setCurrentStoryTime(new Date(target));
  };

  const handleJumpToEvent = (eventId) => {
    if (!anchorRef.current) {
      return;
    }
    const targetEvent = events.find((event) => event.id === eventId);
    if (!targetEvent) {
      return;
    }
    syncAnchorToStoryTime(targetEvent.storyTs);
    setCurrentStoryTime(new Date(targetEvent.storyTs));
  };

  const handleMultiplierChange = (nextMultiplier) => {
    if (!anchorRef.current) {
      return;
    }
    const now = Date.now();
    const { multiplier: currentMultiplier } = debugConfigRef.current;
    const effectiveMultiplier = debugMode ? currentMultiplier : 1;
    const baseStory =
      anchorRef.current.storyStart + (now - anchorRef.current.realStart) * effectiveMultiplier;
    syncAnchorToStoryTime(baseStory);
    setCurrentStoryTime(new Date(anchorRef.current.storyStart));
    debugConfigRef.current.multiplier = nextMultiplier;
    setDebugMultiplier(nextMultiplier);
  };

  const handlePauseToggle = () => {
    if (!anchorRef.current) {
      return;
    }
    const currentTimestamp =
      currentStoryTime?.getTime() ?? anchorRef.current.storyStart ?? Date.now();
    syncAnchorToStoryTime(currentTimestamp);
    setCurrentStoryTime(new Date(currentTimestamp));
    setDebugPaused((prev) => !prev);
  };

  const handleDebugToggle = () => {
    if (!anchorRef.current) {
      return;
    }
    const currentTimestamp =
      currentStoryTime?.getTime() ?? anchorRef.current.storyStart ?? Date.now();
    syncAnchorToStoryTime(currentTimestamp);
    setCurrentStoryTime(new Date(currentTimestamp));

    if (debugMode) {
      setDebugPaused(false);
      handleMultiplierChange(1);
      setDebugMode(false);
    } else {
      setDebugMode(true);
    }
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-6 py-4 text-red-200">
          Failed to load data: {error}
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top,_rgba(240,208,132,0.08),_transparent_45%)]" />
      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-4 pb-6 pt-4 sm:px-6 lg:px-10">
        <header className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-white/5 pb-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl text-white tracking-wide">
              Hobbit Live
            </h1>
            <p className="text-sm text-slate-300/80">
              A living chronicle of the Unexpected Journey — Chapter 1
            </p>
          </div>
          <Clock storyTime={currentStoryTime} day={storyDay} />
        </header>

        <div className="flex flex-1 flex-col gap-6">
      <div className="grid flex-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <SceneView
          currentEvent={currentEvent}
          loading={loading}
          day={storyDay}
          storyTime={currentStoryTime}
          activeCharacters={activeCharacters}
          onViewportRatioChange={setSceneAspectRatio}
        />

            <aside className="flex h-full flex-col gap-6 rounded-3xl border border-white/5 bg-slate-900/60 p-6 backdrop-blur lg:max-h-[calc(100vh-8rem)]">
              <LocationPanel
                location={activeLocation}
                currentEvent={currentEvent}
                loading={loading}
              />
              <CharacterPanel
                characters={characters}
                activeCharacterIds={new Set(activeCharacterIds)}
                loading={loading}
              />
              <div className="rounded-2xl border border-white/5 bg-slate-800/40 p-4">
                <h3 className="font-display text-lg text-white">Now Playing</h3>
                <p className="mt-2 text-sm text-slate-300/80">
                  “An Unexpected Party” — Howard Shore (placeholder soundtrack)
                </p>
              </div>
            </aside>
          </div>

          {lastGeneratedEvent && (
            <div className="flex flex-col gap-3 rounded-3xl border border-accent/40 bg-accent/10 p-5 text-slate-100 shadow-glow">
              <div className="flex items-center justify-between text-xs uppercase tracking-[0.3rem] text-accent">
                <span>Live Beat</span>
                <span>
                  Day {lastGeneratedEvent.day}, {lastGeneratedEvent.time}
                </span>
              </div>
              <h3 className="font-display text-xl text-white">
                {lastGeneratedEvent.event}
              </h3>
              <p className="text-sm text-slate-200/80">
                Location:{' '}
                <span className="text-slate-50">{locationMap[lastGeneratedEvent.location]?.name ?? 'Unknown'}</span>
              </p>
              {lastGeneratedEvent.characters?.length ? (
                <p className="text-sm text-slate-200/80">
                  Companions:{' '}
                  <span className="text-slate-50">
                    {lastGeneratedEvent.characters
                      .map((id) => characterMap[id]?.name ?? 'Unknown')
                      .join(', ')}
                  </span>
                </p>
              ) : null}
            </div>
          )}

          <Timeline
            events={events}
            currentEventId={currentEventIdOverride ?? currentEvent?.id}
            loading={loading}
            characterMap={characterMap}
          />
        </div>
      </div>

      <DebugControls
        enabled={debugMode}
        onToggle={handleDebugToggle}
        onShiftMinutes={handleShiftMinutes}
        onJumpToEvent={handleJumpToEvent}
        events={events}
        currentEventId={currentEvent?.id}
        multiplier={debugMultiplier}
        onMultiplierChange={handleMultiplierChange}
        paused={debugPaused}
        onTogglePause={handlePauseToggle}
        isReady={debugReady}
      />
    </div>
  );
}
