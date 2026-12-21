import assert from "node:assert/strict";
import { test } from "node:test";
import sharp from "sharp";

process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/equipment_mock";
process.env.JWT_SECRET = "equipment-recognition-test-secret";
process.env.OLLAMA_BASE_URL = "http://localhost:11434";
process.env.OLLAMA_MODEL = "qwen3-vl:4b-instruct";

const { prisma } = await import("../src/lib/prisma.js");
const { recognizeEquipment } = await import("../src/modules/equipment/recognition.js");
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
  assert.equal(requests[0].keep_alive, "5m");
  assert.equal(requests[0].think, false);
  assert.equal(requests[0].options.num_ctx, 4096);
  assert.equal(requests[0].options.num_predict, 64);
  const image = Buffer.from(requests[0].messages[1].images[0], "base64");
  assert.equal((await sharp(image).metadata()).width, 768);
  assert.deepEqual(await recognizeEquipment(photo), result);
  assert.equal(requests.length, 1);

  item.recognitionDescription = "A single short bar with two weights.";
  unavailable = true;
  await assert.rejects(recognizeEquipment(photo), { status: 503 });
  unavailable = false;
  assert.deepEqual(await recognizeEquipment(photo), result);
  assert.equal(requests.length, 3);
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
  assert.equal(chat.body.keep_alive, "5m");
});

test("cloud recognition uses the free model and a separate cache without falling back to Ollama", async (t) => {
  const equipment = prisma.equipment;
  const key = env.OPENROUTER_API_KEY;
  const nvidiaKey = env.NVIDIA_API_KEY;
  t.after(() => {
    prisma.equipment = equipment;
    env.OPENROUTER_API_KEY = key;
    env.NVIDIA_API_KEY = nvidiaKey;
  });
  env.OPENROUTER_API_KEY = "mock-key";
  env.NVIDIA_API_KEY = "";
  prisma.equipment = { findMany: async () => [
    { key: "dumbbell", name: "Гантель", recognitionDescription: "A short handle with two weights" },
    { key: "barbell", name: "Штанга", recognitionDescription: "A long bar" }
  ] };
  const photo = await sharp({ create: { width: 200, height: 100, channels: 3, background: "green" } }).png().toBuffer();
  const requests = [];
  let limited = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const body = JSON.parse(options.body);
    requests.push({ url, body, headers: options.headers });
    if (url.endsWith("/api/chat")) return Response.json({ message: { content: '{"equipmentKeys":["barbell"]}' } });
    if (limited) return Response.json({}, { status: 429 });
    return Response.json({ choices: [{ message: { content: '```json\n{"equipmentKeys":["dumbbell"]}\n```' } }] });
  });
  assert.deepEqual(await recognizeEquipment(photo, "nemotron"), [{ key: "dumbbell", name: "Гантель" }]);
  const cloud = requests[0];
  assert.equal(cloud.url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(cloud.body.model, "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free");
  assert.equal(cloud.headers.Authorization, "Bearer mock-key");
  assert.match(cloud.body.messages[1].content[1].image_url.url, /^data:image\/jpeg;base64,/);
  assert.equal(cloud.body.reasoning.enabled, false);
  assert.deepEqual(await recognizeEquipment(photo, "ollama"), [{ key: "barbell", name: "Штанга" }]);
  assert.deepEqual(await recognizeEquipment(photo, "nemotron"), [{ key: "dumbbell", name: "Гантель" }]);
  assert.equal(requests.length, 2);
  const secondPhoto = await sharp({ create: { width: 200, height: 100, channels: 3, background: "yellow" } }).png().toBuffer();
  limited = true;
  await assert.rejects(recognizeEquipment(secondPhoto, "nemotron"), { status: 429 });
  assert.equal(requests.length, 3);
  assert.equal(requests.at(-1).url, cloud.url);
  env.OPENROUTER_API_KEY = "";
  await assert.rejects(recognizeEquipment(secondPhoto, "nemotron"), { status: 503 });
  assert.equal(requests.length, 3);
  env.NVIDIA_API_KEY = "mock-nvidia-key";
  limited = false;
  assert.deepEqual(await recognizeEquipment(photo, "nemotron"), [{ key: "dumbbell", name: "Гантель" }]);
  const direct = requests.at(-1);
  assert.equal(direct.url, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(direct.body.model, "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning");
  assert.equal(direct.body.chat_template_kwargs.enable_thinking, false);
  assert.equal(direct.headers.Authorization, "Bearer mock-nvidia-key");
});
