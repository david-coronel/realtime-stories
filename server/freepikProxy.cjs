"use strict";

const express = require("express");
const path = require("path");
const fs = require("fs/promises");
const crypto = require("crypto");

let dotenvLoaded = false;
try {
  require("dotenv").config({ path: path.resolve(process.cwd(), ".env") });
  dotenvLoaded = true;
} catch (error) {
  if (error && error.code !== "MODULE_NOT_FOUND") {
    console.warn("[Freepik Proxy] Failed to load dotenv", error.message || error);
  }
}

const PORT = Number(process.env.FREEPIK_PROXY_PORT) || 5001;
const FREEPIK_ENDPOINT = "https://api.freepik.com/v1/ai/text-to-image";
const OUTPUT_DIR = path.join(process.cwd(), "public", "generated");

async function ensureOutputDir() {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
}

async function fetchFreepikImage(payload, apiKey) {
  const response = await fetch(FREEPIK_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-freepik-api-key": apiKey
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Freepik request failed (${response.status}): ${text}`);
  }

  const json = await response.json();
  return json;
}

async function storeImage(data) {
  const base64 =
    data?.data?.[0]?.image_base64 ??
    data?.data?.[0]?.imageBase64 ??
    data?.data?.[0]?.b64 ??
    data?.data?.[0]?.base64 ??
    null;

  const url =
    data?.data?.[0]?.url ??
    data?.data?.[0]?.image_url ??
    data?.response?.[0]?.url ??
    null;

  if (!base64 && !url) {
    console.warn("[Freepik Proxy] Response missing image data", JSON.stringify(data).slice(0, 500));
    throw new Error("Freepik response did not contain image data.");
  }

  if (url) {
    return { imageUrl: url };
  }

  const buffer = Buffer.from(base64, "base64");
  const id = crypto.randomUUID();
  const filename = `${id}.png`;
  await ensureOutputDir();
  const outputPath = path.join(OUTPUT_DIR, filename);
  await fs.writeFile(outputPath, buffer);
  return { imageUrl: `/generated/${filename}` };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));
  app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, X-Freepik-Api-Key");
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
  });

  app.post("/api/freepik", async (req, res) => {
    const apiKey =
      process.env.VITE_FREEPIK_API_KEY || process.env.FREEPIK_API_KEY;
    if (!apiKey) {
      return res.status(400).json({
        error: "Missing VITE_FREEPIK_API_KEY or FREEPIK_API_KEY environment variable."
      });
    }

    const {
      prompt,
      style = "cinematic",
      aspect_ratio = "16:9",
      guidance_scale = 7,
      num_images = 1
    } = req.body || {};

    if (!prompt) {
      return res.status(400).json({ error: "Missing prompt in request body." });
    }

    try {
      const response = await fetchFreepikImage(
        { prompt, style, aspect_ratio, guidance_scale, num_images },
        apiKey
      );
      const result = await storeImage(response);
      res.json(result);
    } catch (error) {
      console.error("[Freepik Proxy] Error", error);
      res.status(502).json({ error: error.message });
    }
  });

  app.listen(PORT, "127.0.0.1", () => {
    console.log(`[Freepik Proxy] Listening on http://127.0.0.1:${PORT}`);
    if (dotenvLoaded) {
      console.log("[Freepik Proxy] Loaded .env configuration");
    } else {
      console.log("[Freepik Proxy] dotenv not loaded; relying on existing environment variables");
    }
  });
}

startServer().catch((error) => {
  console.error("[Freepik Proxy] Failed to start server", error);
  process.exit(1);
});
