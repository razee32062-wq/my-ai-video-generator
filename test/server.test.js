import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createAppServer } from "../server.js";

const originalToken = process.env.HF_TOKEN;
delete process.env.HF_TOKEN;

const server = createAppServer();
let origin;

before(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  if (originalToken === undefined) delete process.env.HF_TOKEN;
  else process.env.HF_TOKEN = originalToken;
});

test("serves the frontend from the same origin", async () => {
  const response = await fetch(origin);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /My AI Video Generator/);
});

test("allows only POST for video generation", async () => {
  const response = await fetch(`${origin}/api/generate`);
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "POST");
});

test("rejects malformed or oversized generation requests", async () => {
  const malformed = await fetch(`${origin}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{",
  });
  assert.equal(malformed.status, 400);

  const oversized = await fetch(`${origin}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: "x".repeat(9000), style: "Realistic" }),
  });
  assert.equal(oversized.status, 413);
});

test("does not accept generation requests without server credentials", async () => {
  const response = await fetch(`${origin}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: "A sunrise", style: "Realistic" }),
  });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /not configured/);
});
