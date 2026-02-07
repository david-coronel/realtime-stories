const FREEPIK_DIRECT_ENDPOINT = 'https://api.freepik.com/v1/ai/text-to-image';
const DEFAULT_PROXY_ENDPOINT = '/api/freepik';
const PLACEHOLDER_IMAGE =
  'https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1600&q=80';

const DEBUG_ENABLED = import.meta?.env?.VITE_DEBUG_GENERATION === 'true';

function debugLog(label, payload) {
  if (DEBUG_ENABLED) {
    console.debug(`[Hobbit Live] ${label}`, payload);
  }
}

function buildPrompt({ title, description, locationName, characterNames, quote }) {
  const who = characterNames.length ? `Characters: ${characterNames.join(', ')}.` : '';
  const location = locationName ? `Location: ${locationName}.` : '';
  const quoteLine = quote ? `Key line: "${quote}".` : '';
  const details = description ? `Scene details: ${description}.` : '';

  return (
    `Illustrate a cinematic, high-quality frame from The Hobbit.\n` +
    `Event: ${title}.\n${location}\n${who}\n${details}\n${quoteLine}\n` +
    `Style: dramatic lighting, painterly realism, warm color grading, widescreen composition.`
  );
}

export async function generateSceneImage({
  title,
  description,
  locationName,
  characterNames,
  quote,
  aspectRatio = '16:9'
}) {
  const apiKey = import.meta.env.VITE_FREEPIK_API_KEY;
  if (!apiKey) {
    console.warn('[Hobbit Live] Missing VITE_FREEPIK_API_KEY, using placeholder image.');
    return PLACEHOLDER_IMAGE;
  }

  const proxyEndpoint = import.meta.env.VITE_FREEPIK_PROXY_ENDPOINT ?? DEFAULT_PROXY_ENDPOINT;
  const useDirect = import.meta.env.VITE_FREEPIK_USE_DIRECT === 'true';
  const endpoint = useDirect ? FREEPIK_DIRECT_ENDPOINT : proxyEndpoint;

  if (useDirect) {
    console.warn('[Hobbit Live] Using direct Freepik endpoint from the browser. This may fail due to CORS.');
  }

  const prompt = buildPrompt({ title, description, locationName, characterNames, quote });

  try {
    const headers = {
      'Content-Type': 'application/json'
    };
    if (useDirect) {
      headers['x-freepik-api-key'] = apiKey;
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        prompt,
        style: 'cinematic',
        aspect_ratio: '16:9',
        guidance_scale: 7,
        num_images: 1,
        aspect_ratio: aspectRatio
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const result = await response.json();
    debugLog('[Hobbit Live] Freepik parsed response', result);
    const proxiedUrl = result?.imageUrl ?? null;
    const imageBase64 =
      result?.data?.[0]?.image_base64 ?? result?.data?.[0]?.imageBase64 ?? null;
    const imageUrl =
      result?.data?.[0]?.url ??
      result?.data?.[0]?.image_url ??
      result?.response?.[0]?.url ??
      null;

    if (proxiedUrl) {
      const absoluteUrl = proxiedUrl.startsWith('/')
        ? `${window.location.origin}${proxiedUrl}`
        : proxiedUrl;
      debugLog('[Hobbit Live] Using proxied Freepik image URL', absoluteUrl);
      return absoluteUrl;
    }

    if (imageBase64) {
      try {
        const binaryString = atob(imageBase64);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i += 1) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: 'image/png' });
        const objectUrl = URL.createObjectURL(blob);
        debugLog('[Hobbit Live] Created object URL from Freepik base64', objectUrl);
        return objectUrl;
      } catch (error) {
        console.warn('[Hobbit Live] Failed to convert Freepik base64 image', error);
        return PLACEHOLDER_IMAGE;
      }
    }

    if (!imageUrl) {
      console.warn('[Hobbit Live] Freepik response missing image URL', result);
      return PLACEHOLDER_IMAGE;
    }

    return imageUrl;
  } catch (error) {
    console.warn('[Hobbit Live] Freepik request failed', error?.message ?? error);
    return PLACEHOLDER_IMAGE;
  }
}
