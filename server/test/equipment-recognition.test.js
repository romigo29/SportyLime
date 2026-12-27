import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";

process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/equipment_mock";
process.env.JWT_SECRET = "equipment-recognition-test-secret";
process.env.OLLAMA_BASE_URL = "http://localhost:11434";
process.env.OLLAMA_MODEL = "qwen3-vl:4b-instruct";

const { prisma } = await import("../src/lib/prisma.js");
const { recognizeEquipment, warmupEquipmentModel } = await import("../src/modules/equipment/recognition.js");
const { env } = await import("../src/config/env.js");

test("equipment recognition keeps the model warm and reuses only successful results for the current catalog", async (t) => {
  const photo = await sharp({ create: { width: 900, height: 600, channels: 3, background: "blue" } }).png().toBuffer();
  const item = { key: "dumbbell", name: "Гантель", recognitionDescription: "A short handle with two weights." };
  const equipment = prisma.equipment;
  t.after(() => { prisma.equipment = equipment; });
  prisma.equipment = { findMany: async () => [item] };

  const requests = [];
  let unavailable = false;
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    requests.push(body);
    if (unavailable) return Response.json({}, { status: 503 });
    return Response.json({ message: { content: JSON.stringify({ equipmentKeys: ["dumbbell"] }) } });
  });

  const result = [{ key: item.key, name: item.name }];
  assert.deepEqual(await recognizeEquipment(photo), result);
  assert.equal(requests[0].keep_alive, env.OLLAMA_KEEP_ALIVE);
  assert.equal(requests[0].think, false);
  assert.equal(requests[0].options.num_ctx, 4096);
  assert.equal(requests[0].options.num_predict, 64);
  const image = Buffer.from(requests[0].messages[1].images[0], "base64");
  assert.equal((await sharp(image).metadata()).width, 768);
  const sources = [];
  assert.deepEqual(await recognizeEquipment(photo, { onSource: (source) => sources.push(source) }), result);
  assert.equal(requests.length, 1);
  assert.deepEqual(await recognizeEquipment(photo, { bypassCache: true, onSource: (source) => sources.push(source) }), result);
  assert.deepEqual(sources, ["cache", "model"]);
  assert.equal(requests.length, 2);

  item.recognitionDescription = "A single short bar with two weights.";
  unavailable = true;
  await assert.rejects(recognizeEquipment(photo), { status: 503 });
  unavailable = false;
  assert.deepEqual(await recognizeEquipment(photo), result);
  assert.equal(requests.length, 4);
});

test("startup preloads the model and concurrent warmups share the request", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return Response.json({ done: true });
  });
  await Promise.all([warmupEquipmentModel(), warmupEquipmentModel()]);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.endsWith("/api/generate"));
  assert.equal(calls[0].body.model, env.OLLAMA_MODEL);
  assert.equal(calls[0].body.keep_alive, env.OLLAMA_KEEP_ALIVE);
});

test("GPU mode retries once and refuses CPU inference", async (t) => {
  const originalGpuRequirement = env.OLLAMA_REQUIRE_GPU;
  const equipment = prisma.equipment;
  t.after(() => {
    env.OLLAMA_REQUIRE_GPU = originalGpuRequirement;
    prisma.equipment = equipment;
  });
  env.OLLAMA_REQUIRE_GPU = true;
  prisma.equipment = { findMany: async () => [{ key: "jump-rope", name: "Скакалка", recognitionDescription: "A rope with handles" }] };
  const photo = await sharp({ create: { width: 120, height: 100, channels: 3, background: "red" } }).png().toBuffer();
  const requests = [];
  let gpuAvailable = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const body = options.body ? JSON.parse(options.body) : null;
    requests.push({ url, body });
    if (url.endsWith("/api/ps")) return Response.json({ models: [{ name: env.OLLAMA_MODEL, size: 100, size_vram: gpuAvailable ? 100 : 0 }] });
    if (url.endsWith("/api/chat")) return Response.json({ message: { content: '{"equipmentKeys":["jump-rope"]}' } });
    return Response.json({ done: true });
  });
  await assert.rejects(recognizeEquipment(photo), { status: 503 });
  assert.equal(requests.filter(({ body }) => body?.keep_alive === 0).length, 2);
  assert.equal(requests.filter(({ url }) => url.endsWith("/api/chat")).length, 0);
  gpuAvailable = true;
  assert.deepEqual(await recognizeEquipment(photo), [{ key: "jump-rope", name: "Скакалка" }]);
  const chat = requests.find(({ url }) => url.endsWith("/api/chat"));
  assert.equal(chat.body.options.num_gpu, 99);
  assert.equal(chat.body.keep_alive, env.OLLAMA_KEEP_ALIVE);
});

test("recognition validates local model output before caching", async (t) => {
  const equipment = prisma.equipment;
  t.after(() => { prisma.equipment = equipment; });
  prisma.equipment = { findMany: async () => [
    { key: "barbell", name: "Штанга", recognitionDescription: "A long bar" }
  ] };
  const photo = await sharp({ create: { width: 200, height: 100, channels: 3, background: "green" } }).png().toBuffer();
  const requests = [];
  let content = '{"equipmentKeys":["unknown"]}';
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return Response.json({ message: { content } });
  });
  await assert.rejects(recognizeEquipment(photo), { status: 502 });
  content = '{"equipmentKeys":["barbell"]}';
  const result = [{ key: "barbell", name: "Штанга" }];
  assert.deepEqual(await recognizeEquipment(photo), result);
  assert.deepEqual(await recognizeEquipment(photo), result);
  assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(request.url, "http://localhost:11434/api/chat");
    assert.equal(request.body.model, env.OLLAMA_MODEL);
  }
});
