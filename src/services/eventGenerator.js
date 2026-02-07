import { decomposeStoryTimestamp } from '../utils/storyTime.js';

const DEFAULT_MODEL = 'mistralai/mistral-small-3.2-24b-instruct';
const DEFAULT_BASE_URL = 'https://openrouter.ai/api/v1';
const REQUIRED_FIELDS = ['title', 'description', 'location', 'characters'];
const DEBUG_ENABLED = import.meta?.env?.VITE_DEBUG_GENERATION === 'true';

function debugLog(label, payload) {
  if (DEBUG_ENABLED) {
    console.debug(`[Hobbit Live] ${label}`, payload);
  }
}

function stripSummary(text) {
  if (!text) {
    return '';
  }
  return String(text).replace(/[“”"']/g, '').trim();
}

function buildFallbackEvent({ targetTimestamp, day, time, previousEvent, nextEvent, characters, locations }) {
  const storyTs = Math.floor(targetTimestamp / 60_000) * 60_000;
  const storyDate = new Date(storyTs);

  const locationId = previousEvent?.location ?? nextEvent?.location ?? locations[0]?.id ?? 'loc_bag_end';
  const locationName = locations.find((entry) => entry.id === locationId)?.name ?? 'the road';

  let title;
  if (previousEvent && nextEvent) {
    title = `Between “${stripSummary(previousEvent.event)}” and “${stripSummary(nextEvent.event)}”`;
  } else if (previousEvent) {
    title = `After “${stripSummary(previousEvent.event)}”`;
  } else if (nextEvent) {
    title = `Prelude to “${stripSummary(nextEvent.event)}”`;
  } else {
    title = `Interlude at ${time}`;
  }

  const description = `A quiet beat settles over ${locationName} around ${time}, the tale pausing before the next turn.`;

  const characterSet = new Set();
  (previousEvent?.characters ?? []).forEach((id) => characterSet.add(id));
  if (!characterSet.size) {
    (nextEvent?.characters ?? []).forEach((id) => characterSet.add(id));
  }
  if (!characterSet.size) {
    (Array.isArray(characters) ? characters : [])
      .slice(0, 2)
      .forEach((character) => {
        if (character?.id) {
          characterSet.add(character.id);
        }
      });
  }

  return {
    title,
    description,
    location: locationId,
    characters: Array.from(characterSet).filter(Boolean),
    quote: previousEvent?.quote ?? nextEvent?.quote ?? undefined,
    storyTs,
    storyDate
  };
}

function extractJsonPayload(rawContent) {
  if (typeof rawContent !== 'string') {
    return null;
  }
  const trimmed = rawContent.trim();
  if (!trimmed) {
    return null;
  }

  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch) {
    const inner = fencedMatch[1].trim();
    if (inner) {
      return inner;
    }
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1).trim();
  }

  return trimmed;
}

async function callOpenRouter({ apiKey, baseUrl, model, messages }) {
  console.log('[Hobbit Live] OpenRouter request', { model, messageCount: messages.length });
  debugLog('Generation request', { model, messages });
  try {
    const referer = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': referer,
        'X-Title': 'Hobbit Live Minute Generator'
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        max_tokens: 380,
        temperature: 0.85,
        messages
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    debugLog('OpenRouter raw response', data);
    console.log('[Hobbit Live] OpenRouter response received', {
      hasChoices: Array.isArray(data?.choices),
      finishReason: data?.choices?.[0]?.finish_reason ?? null
    });

    const content = data?.choices?.[0]?.message?.content ?? '';
    const payloadString = extractJsonPayload(content);
    if (!payloadString) {
      console.warn('[Hobbit Live] OpenRouter response missing JSON payload', { contentLength: content.length });
      return null;
    }

    try {
      const parsed = JSON.parse(payloadString);
      debugLog('Parsed OpenRouter payload', parsed);
      return parsed;
    } catch (error) {
      console.warn('[Hobbit Live] Failed to parse OpenRouter JSON', error.message);
      return null;
    }
  } catch (error) {
    console.warn('[Hobbit Live] OpenRouter request failed', error.message);
    return null;
  }
}

function validateEventShape(rawEvent) {
  const missing = [];
  if (!rawEvent || typeof rawEvent !== 'object') {
    return { missing: REQUIRED_FIELDS, event: {} };
  }

  const event = { ...rawEvent };

  REQUIRED_FIELDS.forEach((field) => {
    if (event[field] === undefined || event[field] === null || event[field] === '') {
      missing.push(field);
    }
  });

  if (!Array.isArray(event.characters)) {
    event.characters = [];
    if (!missing.includes('characters')) {
      missing.push('characters');
    }
  } else {
    event.characters = event.characters.map((value) => String(value));
  }

  return { missing, event };
}

export async function generateEventForMinute({
  targetTimestamp,
  previousEvent,
  nextEvent,
  characters,
  locations
}) {
  const { day, time } = decomposeStoryTimestamp(targetTimestamp);
  const fallback = buildFallbackEvent({
    targetTimestamp,
    day,
    time,
    previousEvent,
    nextEvent,
    characters,
    locations
  });
  const storyTs = fallback.storyTs;
  const storyDate = fallback.storyDate;
  const uniqueId = `gen_${String(day).padStart(3, '0')}_${time.replace(':', '')}`;

  const apiKey = import.meta.env.VITE_OPENROUTER_API_KEY;
  const baseUrl = import.meta.env.VITE_OPENROUTER_BASE_URL ?? DEFAULT_BASE_URL;
  const model = import.meta.env.VITE_OPENROUTER_MODEL ?? DEFAULT_MODEL;

  let generated = null;
  let provider = 'fallback';

  console.log('[Hobbit Live] Generating minute beat', {
    id: uniqueId,
    day,
    time,
    hasApiKey: Boolean(apiKey),
    previousEvent: previousEvent?.id ?? null,
    nextEvent: nextEvent?.id ?? null
  });

  if (apiKey) {
    const context = {
      targetMinute: { day, time },
      previousEvent: previousEvent
        ? {
            title: previousEvent.event,
            time: previousEvent.time,
            characters: previousEvent.characters,
            location: previousEvent.location,
            quote: previousEvent.quote
          }
        : null,
      nextEvent: nextEvent
        ? {
            title: nextEvent.event,
            time: nextEvent.time,
            characters: nextEvent.characters,
            location: nextEvent.location,
            quote: nextEvent.quote
          }
        : null,
      availableCharacters: characters.map((character) => character.id),
      availableLocations: locations.map((location) => location.id)
    };

    const payload = await callOpenRouter({
      apiKey,
      baseUrl,
      model,
      messages: [
        {
          role: 'system',
          content:
            'You craft a single cinematic beat for a Tolkien-inspired stream. ' +
            'Return ONLY JSON exactly like {"event":{"title":"...","description":"...","location":"loc_id","characters":["char_id"],"quote":"optional"}}.'
        },
        {
          role: 'user',
      content: `Context: ${JSON.stringify(context)}\nRespond with ONLY JSON.`
        }
      ]
    });

    if (!payload) {
      console.log('[Hobbit Live] No payload returned from OpenRouter, will use fallback');
    }

    if (payload?.event) {
      debugLog('OpenRouter event payload', payload.event);
      const { missing, event } = validateEventShape(payload.event);
      if (missing.length) {
        console.warn('[Hobbit Live] OpenRouter event missing fields', {
          missing,
          rawEvent: payload.event
        });
      }

      const allowedCharacters = new Set(characters.map((character) => character.id));
      let characterList = (event.characters ?? []).filter((id) => allowedCharacters.has(id));
      if (!characterList.length) {
        characterList = fallback.characters;
      }

      const knownLocations = new Set(locations.map((location) => location.id));
      const locationId = knownLocations.has(event.location) ? event.location : fallback.location;

      debugLog('OpenRouter normalized values', {
        title: event.title,
        description: event.description,
        locationId,
        characterList
      });

      generated = {
        title: event.title ?? fallback.title,
        description: event.description ?? fallback.description,
        location: locationId,
        characters: characterList,
        quote: event.quote ?? fallback.quote
      };
      provider = 'openrouter';
      console.log('[Hobbit Live] OpenRouter event accepted', {
        id: uniqueId,
        title: generated.title,
        location: generated.location,
        characters: generated.characters
      });
    } else if (payload) {
      console.warn('[Hobbit Live] OpenRouter payload missing "event" key', payload);
    }
  } else {
    console.log('[Hobbit Live] OpenRouter API key not configured; using fallback beat');
  }

  const finalTitle = generated?.title ?? fallback.title;
  const finalDescription = generated?.description ?? fallback.description;
  const finalLocation = generated?.location ?? fallback.location;
  const finalCharacters = generated?.characters ?? fallback.characters;
  const finalQuote = generated?.quote ?? fallback.quote;

  if (!generated) {
    console.info('[Hobbit Live] Using fallback event for minute', { id: uniqueId });
  }

  if (DEBUG_ENABLED) {
    debugLog('Final minute event', {
      id: uniqueId,
      day,
      time,
      title: finalTitle,
      location: finalLocation,
      characters: finalCharacters
    });
  }

  return {
    id: uniqueId,
    day,
    time,
    location: finalLocation,
    characters: finalCharacters,
    event: finalTitle,
    description: finalDescription,
    quote: finalQuote,
    canonical: false,
    generated: true,
    provider,
    storyDate,
    storyTs
  };
}
