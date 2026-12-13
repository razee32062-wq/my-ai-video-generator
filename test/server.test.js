import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createAppServer } from "../server.js";

let server;
let origin;
let activeEnv;
let mockFetch;
let upstreamRequests;

before(async () => {
  activeEnv = {
    AGNES_TESTING_MODE: "false",
    AGNES_OWNER_TOKEN: "test-owner-token",
    AGNES_API_KEY: "test-agnes-key",
  };
  upstreamRequests = [];
  mockFetch = async (url, options = {}) => {
    upstreamRequests.push({ url: String(url), options });
    if (String(url).startsWith("https://apihub.agnes-ai.com/v1/videos")) {
      return new Response(JSON.stringify({ video_id: "video_mock_123", status: "queued" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (String(url).startsWith("https://apihub.agnes-ai.com/agnesapi")) {
      return new Response(JSON.stringify({
        video_id: "video_mock_123",
        status: "succeeded",
        progress: 100,
        video_url: "https://mock.example/generated.mp4",
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    throw new Error("Unexpected mock request");
  };

  server = createAppServer({ env: activeEnv, fetch: mockFetch });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("serves the existing mobile prompt, Generate button, and preview UI", async () => {
  const response = await fetch(origin);
  assert.equal(response.status, 200);
  const page = await response.text();
  assert.match(page, /id="prompt"/);
  assert.match(page, /Generate video/);
  assert.match(page, /id="video-preview"/);
  assert.match(page, /id="agnes-owner-token"/);
  assert.match(page, /type="password"/);
  assert.match(page, /121 frames @ 24 fps/);

  const scriptResponse = await fetch(`${origin}/script.js`);
  const script = await scriptResponse.text();
  assert.match(script, /\/api\/generate/);
  assert.match(script, /\/api\/videos\//);
  assert.match(script, /"x-agnes-owner-token": ownerToken/);
  assert.equal((script.match(/addEventListener\("submit"/g) ?? []).length, 1);
  assert.doesNotMatch(script, /localStorage|sessionStorage/);
  assert.doesNotMatch(script, /test-agnes-key|AGNES_API_KEY|Authorization/);
});

test("rejects public generation and never calls Agnes", async () => {
  upstreamRequests.length = 0;
  const response = await fetch(`${origin}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: "A sunrise", style: "Realistic" }),
  });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /Owner\/testing generation mode/);
  assert.equal(upstreamRequests.length, 0);
});

test("owner mode creates a mocked Agnes task with the official model and 5-second settings", async () => {
  upstreamRequests.length = 0;
  activeEnv.AGNES_TESTING_MODE = "true";

  const response = await fetch(`${origin}/api/generate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Agnes-Owner-Token": "test-owner-token",
    },
    body: JSON.stringify({ prompt: "A sunrise", style: "Cinematic" }),
  });
  assert.equal(response.status, 202);
  assert.deepEqual(await response.json(), { video_id: "video_mock_123", status: "queued" });
  assert.equal(upstreamRequests.length, 1);

  const upstream = upstreamRequests[0];
  assert.equal(upstream.url, "https://apihub.agnes-ai.com/v1/videos");
  assert.equal(upstream.options.method, "POST");
  assert.equal(upstream.options.headers.Authorization, "Bearer test-agnes-key");
  const payload = JSON.parse(upstream.options.body);
  assert.equal(payload.model, "agnes-video-v2.0");
  assert.equal(payload.num_frames, 121);
  assert.equal(payload.frame_rate, 24);
  assert.equal(payload.height, 768);
  assert.equal(payload.width, 1152);
  assert.match(payload.prompt, /Cinematic composition/);
});

test("status polling requires owner authorization and uses video_id", async () => {
  upstreamRequests.length = 0;

  const denied = await fetch(`${origin}/api/videos/video_mock_123`);
  assert.equal(denied.status, 403);
  assert.equal(upstreamRequests.length, 0);

  const response = await fetch(`${origin}/api/videos/video_mock_123`, {
    headers: { "X-Agnes-Owner-Token": "test-owner-token" },
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    video_id: "video_mock_123",
    status: "completed",
    progress: 100,
    video_url: "https://mock.example/generated.mp4",
    error: null,
  });
  assert.equal(upstreamRequests.length, 1);
  assert.equal(
    upstreamRequests[0].url,
    "https://apihub.agnes-ai.com/agnesapi?video_id=video_mock_123",
  );
  assert.equal(upstreamRequests[0].options.headers.Authorization, "Bearer test-agnes-key");
});

test("rejects oversized prompts without calling Agnes", async () => {
  activeEnv.AGNES_TESTING_MODE = "true";
  upstreamRequests.length = 0;
  const response = await fetch(`${origin}/api/generate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Agnes-Owner-Token": "test-owner-token",
    },
    body: JSON.stringify({ prompt: "x".repeat(501), style: "Realistic" }),
  });
  assert.equal(response.status, 400);
  assert.equal(upstreamRequests.length, 0);
});

test("API key and owner token never appear in browser assets", async () => {
  const [home, script] = await Promise.all([
    fetch(origin).then((response) => response.text()),
    fetch(`${origin}/script.js`).then((response) => response.text()),
  ]);
  assert.doesNotMatch(home + script, /test-agnes-key|test-owner-token|AGNES_API_KEY|AGNES_OWNER_TOKEN/);
});
