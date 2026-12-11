import "dotenv/config";

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const staticFiles = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/script.js": ["script.js", "text/javascript; charset=utf-8"],
};
const generationDisabledMessage =
  "Video generation is disabled: Hugging Face lists this model with a paid provider, and this app does not make paid inference requests.";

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

function handleGenerate(response) {
  sendJson(response, 503, { error: generationDisabledMessage });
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
      handleGenerate(response);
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
