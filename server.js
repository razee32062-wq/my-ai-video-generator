import "dotenv/config";

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { InferenceClient } from "@huggingface/inference";

const root = fileURLToPath(new URL(".", import.meta.url));
const model = "Wan-AI/Wan2.2-TI2V-5B";
const styles = {
  Realistic: "",
  Cinematic: "Cinematic lighting and camera movement.",
  Cartoon: "Animated cartoon style.",
};
const staticFiles = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/script.js": ["script.js", "text/javascript; charset=utf-8"],
};
const generationWindowMs = 60 * 60 * 1000;
const maxGenerationsPerWindow = 3;
const generationStarts = [];
const client = new InferenceClient(process.env.HF_TOKEN);

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
  const chunks = [];
  let length = 0;

  for await (const chunk of request) {
    length += chunk.length;
    if (length > 8 * 1024) {
      const error = new Error("Request body is too large.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Send a valid JSON request.");
    error.statusCode = 400;
    throw error;
  }
}

function hasGenerationCapacity() {
  const now = Date.now();
  while (generationStarts.length && now - generationStarts[0] >= generationWindowMs) {
    generationStarts.shift();
  }

  if (generationStarts.length >= maxGenerationsPerWindow) return false;
  generationStarts.push(now);
  return true;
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

async function handleGenerate(request, response) {
  const contentType = request.headers["content-type"]?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    sendJson(response, 415, { error: "Send the prompt as JSON." });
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
    typeof body !== "object" ||
    typeof body.prompt !== "string" ||
    !body.prompt.trim() ||
    body.prompt.trim().length > 500 ||
    !Object.hasOwn(styles, body.style)
  ) {
    sendJson(response, 400, { error: "Enter a prompt of up to 500 characters and choose a valid style." });
    return;
  }
  if (!process.env.HF_TOKEN) {
    sendJson(response, 503, { error: "Video generation is not configured on the server." });
    return;
  }
  if (!hasGenerationCapacity()) {
    sendJson(response, 429, { error: "This demo has reached its limit of 3 video generations per hour. Please try again later." });
    return;
  }

  const prompt = [body.prompt.trim(), styles[body.style]].filter(Boolean).join(" ");
  try {
    const video = await client.textToVideo({
      provider: "auto",
      model,
      inputs: prompt,
    });
    const videoBytes = Buffer.from(await video.arrayBuffer());

    response.writeHead(200, {
      "Content-Type": "video/mp4",
      "Content-Length": videoBytes.length,
      "Content-Disposition": 'attachment; filename="generated-video.mp4"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(videoBytes);
  } catch (error) {
    console.error("Hugging Face video generation failed:", error?.name ?? "UnknownError");
    sendJson(response, 502, {
      error: "Hugging Face could not generate this video. Check your token permissions, provider access, and available credits.",
    });
  }
}

export function createAppServer() {
  return createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;

    if (pathname === "/api/generate") {
      if (request.method !== "POST") {
        response.setHeader("Allow", "POST");
        sendJson(response, 405, { error: "Use POST to generate a video." });
        return;
      }
      await handleGenerate(request, response);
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
  if (!process.env.HF_TOKEN) {
    console.error("HF_TOKEN is missing. Add it to the server environment before starting.");
    process.exitCode = 1;
  } else {
    createAppServer().listen(port, "0.0.0.0", () => {
      console.log(`Video generator listening on port ${port}`);
    });
  }
}
