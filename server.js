import "dotenv/config";

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { timingSafeEqual } from "node:crypto";

const root = fileURLToPath(new URL(".", import.meta.url));
const staticFiles = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/script.js": ["script.js", "text/javascript; charset=utf-8"],
};
const AGNES_CREATE_URL = "https://apihub.agnes-ai.com/v1/videos";
const AGNES_STATUS_URL = "https://apihub.agnes-ai.com/agnesapi";
const MODEL = "agnes-video-v2.0";
const FRAME_RATE = 24;
const NUM_FRAMES = 121;
const generationWindowMs = 60 * 60 * 1000;
const maxGenerationAttempts = 5;
const generationAttempts = [];

export function getAgnesDuration() {
  return {
    frameRate: FRAME_RATE,
    numFrames: NUM_FRAMES,
    approximateSeconds: NUM_FRAMES / FRAME_RATE,
  };
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

async function serveStatic(pathname, response) {
  const file = staticFiles[pathname];
  if (!file) return false;

  const [filename, contentType] = file;
  const content = await readFile(join(root, filename));
  response.writeHead(200, {
    "Content-Type": contentType,
    "Cache-Control": "no-cache",
  });
  response.end(content);
  return true;
}

async function readJsonBody(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 16 * 1024) {
      const error = new Error("Request body is too large.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Send valid JSON.");
    error.statusCode = 400;
    throw error;
  }
}

function ownerAuthorized(request, env) {
  const ownerToken = env.AGNES_OWNER_TOKEN;
  if (!ownerToken) return false;
  const supplied = request.headers["x-agnes-owner-token"];
  if (typeof supplied !== "string") return false;

  const suppliedBytes = Buffer.from(supplied);
  const ownerBytes = Buffer.from(ownerToken);
  return suppliedBytes.length === ownerBytes.length && timingSafeEqual(suppliedBytes, ownerBytes);
}

function testingGenerationAllowed(env) {
  return env.AGNES_TESTING_MODE === "true";
}

function withinRequestLimit() {
  const now = Date.now();
  while (generationAttempts.length && now - generationAttempts[0] >= generationWindowMs) {
    generationAttempts.shift();
  }
  if (generationAttempts.length >= maxGenerationAttempts) return false;
  generationAttempts.push(now);
  return true;
}

async function agnesRequest(fetchImpl, env, url, options = {}) {
  const apiKey = env.AGNES_API_KEY;
  if (!apiKey) {
    const error = new Error("AGNES_API_KEY is not configured.");
    error.statusCode = 503;
    throw error;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    const response = await fetchImpl(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    const text = await response.text();
    let payload = {};
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { message: "Agnes returned an unreadable response." };
      }
    }
    if (!response.ok) {
      const error = new Error("Agnes rejected the request.");
      error.statusCode = response.status === 429 ? 429 : 502;
      error.agnesPayload = payload;
      throw error;
    }
    return payload;
  } catch (error) {
    if (error.name === "AbortError") {
      const timeoutError = new Error("Agnes timed out.");
      timeoutError.statusCode = 504;
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeStatus(payload) {
  const raw = String(payload.status ?? payload.state ?? "").toLowerCase();
  if (["succeeded", "success", "completed", "done", "complete"].includes(raw)) return "completed";
  if (["failed", "error", "cancelled", "canceled"].includes(raw)) return "failed";
  if (["queued", "pending", "waiting"].includes(raw)) return "queued";
  if (["in_progress", "processing", "running"].includes(raw)) return "processing";
  return "processing";
}

function findVideoUrl(payload) {
  return payload.video_url
    ?? payload.videoUrl
    ?? payload.output_url
    ?? payload.outputUrl
    ?? payload.url
    ?? payload.result?.video_url
    ?? payload.result?.url
    ?? null;
}

async function handleGenerate(request, response, env, fetchImpl) {
  if (!testingGenerationAllowed(env)) {
    sendJson(response, 503, {
      error: "Owner/testing generation mode is off. Live public generation is disabled.",
    });
    return;
  }
  if (!ownerAuthorized(request, env)) {
    sendJson(response, 403, { error: "Owner authorization required." });
    return;
  }
  if (!env.AGNES_API_KEY) {
    sendJson(response, 503, { error: "AGNES_API_KEY is not configured on the server." });
    return;
  }
  if (!withinRequestLimit()) {
    sendJson(response, 429, { error: "Owner testing limit reached. Try again later." });
    return;
  }

  let body;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    sendJson(response, error.statusCode ?? 400, { error: error.message });
    return;
  }
  if (
    !body ||
    typeof body.prompt !== "string" ||
    !body.prompt.trim() ||
    body.prompt.trim().length > 500
  ) {
    sendJson(response, 400, { error: "Prompt must contain 1 to 500 characters." });
    return;
  }

  const style = typeof body.style === "string" ? body.style : "Realistic";
  const prompt = [body.prompt.trim(), style === "Cinematic"
    ? "Cinematic composition and smooth camera motion."
    : style === "Cartoon"
      ? "Animated cartoon style."
      : "Realistic visual style."].join(" ");

  try {
    const created = await agnesRequest(fetchImpl, env, AGNES_CREATE_URL, {
      method: "POST",
      body: JSON.stringify({
        model: MODEL,
        prompt,
        height: 768,
        width: 1152,
        num_frames: NUM_FRAMES,
        frame_rate: FRAME_RATE,
      }),
    });
    const videoId = created.video_id ?? created.id;
    if (!videoId) {
      sendJson(response, 502, { error: "Agnes did not return a video_id." });
      return;
    }
    sendJson(response, 202, { video_id: String(videoId), status: "queued" });
  } catch (error) {
    console.error("Agnes video creation failed:", error.statusCode ?? "unknown");
    sendJson(response, error.statusCode ?? 502, {
      error: "Agnes could not create the video task.",
    });
  }
}

async function handleStatus(response, videoId, env, fetchImpl) {
  if (!testingGenerationAllowed(env) || !env.AGNES_API_KEY) {
    sendJson(response, 503, { error: "Owner/testing generation mode is unavailable." });
    return;
  }
  if (!/^[A-Za-z0-9._-]{1,128}$/.test(videoId)) {
    sendJson(response, 400, { error: "Invalid video_id." });
    return;
  }

  try {
    const statusUrl = new URL(AGNES_STATUS_URL);
    statusUrl.searchParams.set("video_id", videoId);
    const payload = await agnesRequest(fetchImpl, env, statusUrl.toString(), { method: "GET" });
    const status = normalizeStatus(payload);
    sendJson(response, 200, {
      video_id: videoId,
      status,
      progress: typeof payload.progress === "number" ? payload.progress : null,
      video_url: status === "completed" ? findVideoUrl(payload) : null,
      error: status === "failed" ? "Agnes video generation failed." : null,
    });
  } catch (error) {
    console.error("Agnes video status failed:", error.statusCode ?? "unknown");
    sendJson(response, error.statusCode ?? 502, {
      error: "Could not retrieve the Agnes video status.",
    });
  }
}

export function createAppServer(options = {}) {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetch ?? globalThis.fetch;
  return createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;

    if (pathname === "/api/generate") {
      if (request.method !== "POST") {
        response.setHeader("Allow", "POST");
        sendJson(response, 405, { error: "Use POST to generate a video." });
        return;
      }
      await handleGenerate(request, response, env, fetchImpl);
      return;
    }

    const statusMatch = pathname.match(/^\/api\/videos\/([^/]+)$/);
    if (statusMatch) {
      if (request.method !== "GET") {
        response.setHeader("Allow", "GET");
        sendJson(response, 405, { error: "Use GET to query a video." });
        return;
      }
      if (!ownerAuthorized(request, env)) {
        sendJson(response, 403, { error: "Owner authorization required." });
        return;
      }
      await handleStatus(response, decodeURIComponent(statusMatch[1]), env, fetchImpl);
      return;
    }

    if (request.method === "GET" && await serveStatic(pathname, response)) return;
    sendJson(response, 404, { error: "Not found." });
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid TCP port.");
  }
  createAppServer().listen(port, "0.0.0.0", () => {
    console.log(`Video generator listening on port ${port}`);
  });
}
