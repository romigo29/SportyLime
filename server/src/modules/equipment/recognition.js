import { createHash } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { env } from "../../config/env.js";
import { httpError } from "../../lib/http.js";
import { getCatalogEquipment } from "../training/catalog.js";

const similarLegMachines = new Map([
  ["hack-squat", "leg-press"],
  ["leg-press", "hack-squat"]
]);

const recognitionCache = new Map();
const cacheDurationMs = 10 * 60_000;
const cacheLimit = 32;
const inferenceOptions = { temperature: 0, num_ctx: 4096, num_predict: 64, num_thread: 6 };
const nemotronModel = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning";

export function isNemotronAvailable() {
  return Boolean(env.NVIDIA_API_KEY || env.OPENROUTER_API_KEY);
}

async function recognizeWithNemotron(photo, prompt) {
  if (!isNemotronAvailable()) throw httpError(503, "Облачное распознавание не настроено");
  const direct = Boolean(env.NVIDIA_API_KEY);
  const url = direct ? "https://integrate.api.nvidia.com/v1/chat/completions" : "https://openrouter.ai/api/v1/chat/completions";
  const key = direct ? env.NVIDIA_API_KEY : env.OPENROUTER_API_KEY;
  const signal = AbortSignal.timeout(Math.min(env.OLLAMA_TIMEOUT_MS, 45_000));
  const started = performance.now();
  let response;
  let data;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: direct ? nemotronModel : `${nemotronModel}:free`,
        stream: false,
        temperature: 0,
        max_tokens: 64,
        ...(direct ? { top_k: 1, chat_template_kwargs: { enable_thinking: false } } : { reasoning: { enabled: false } }),
        messages: [
          { role: "system", content: `${prompt}\nReturn only a JSON object with the key equipmentKeys and no additional text.` },
          { role: "user", content: [
            { type: "text", text: "Classify the equipment in this photo." },
            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${photo.toString("base64")}` } }
          ] }
        ]
      }),
      signal
    });
    if (response.ok) data = await response.json();
    else await response.body?.cancel();
  } catch {
    if (signal.aborted) throw httpError(504, "Облачная модель не успела обработать фотографию");
    throw httpError(response?.ok ? 502 : 503, "Не удалось получить ответ облачной модели");
  }
  if (response.status === 429) throw httpError(429, "Бесплатный лимит облачной модели временно исчерпан. Попробуйте позже");
  if (!response.ok) throw httpError(503, "Облачная модель недоступна. Проверьте подключение к интернету и настройки API");
  console.info("Облачное распознавание Nemotron (сек.):", Math.round((performance.now() - started) / 10) / 100);
  return data?.choices?.[0]?.message?.content;
}

async function ollamaRequest(path, body, signal) {
  const response = await fetch(`${env.OLLAMA_BASE_URL.replace(/\/+$/, "")}${path}`, {
    method: body ? "POST" : "GET",
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    signal
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw httpError(503, "Модель распознавания недоступна");
  }
  return response.json();
}

async function ensureGpuModel(signal, options) {
  const model = env.OLLAMA_MODEL;
  const modelName = model.split("/").at(-1).includes(":") ? model : `${model}:latest`;
  for (let attempt = 0; attempt < 2; attempt++) {
    await ollamaRequest("/api/generate", { model, keep_alive: env.OLLAMA_KEEP_ALIVE, options }, signal);
    const { models } = await ollamaRequest("/api/ps", null, signal);
    const loaded = models?.find((item) => item.name === modelName || item.model === modelName);
    if (loaded?.size_vram > 0 && loaded.size_vram >= loaded.size * 0.99) return;
    // Release a CPU or partially offloaded model before the one bounded retry.
    await ollamaRequest("/api/generate", { model, keep_alive: 0 }, signal);
  }
  throw httpError(503, "Видеокарта недоступна для распознавания. Попробуйте позже или выберите оборудование в фильтре");
}

async function preparePhoto(buffer) {
  const isJpeg = buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (!isJpeg && !isPng) throw httpError(415, "Выберите фотографию в формате JPEG или PNG");

  try {
    return await sharp(buffer, { limitInputPixels: 25_000_000, failOn: "warning" })
      .autoOrient()
      .resize(768, 768, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    throw httpError(400, "Не удалось прочитать фото. Попробуйте другое изображение до 25 мегапикселей");
  }
}

async function recognizePhoto(photo, equipment, provider) {
  const byKey = new Map(equipment.map((item) => [item.key, item]));
  const schema = z.strictObject({ equipmentKeys: z.array(z.enum([...byKey.keys()])).max(3) });
  const prompt = [
    "Identify visible gym equipment. Return up to 3 catalog keys in equipmentKeys, main subject first; [] if unclear.",
    "One specific type per machine; combination stations may have multiple distinct visible setups. Ignore integrated parts, labels and instructions.",
    "Barbell requires a visible long two-handed bar; plates and rack pegs alone do not count.",
    "Angled machines: hack-squat has two shoulder pads above the sliding backrest; leg-press has a raised footplate sliding toward a fixed lower seat.",
    "A seated machine with two rigid swinging arms and vertical grips is pec-deck, even if cables drive it. Cable-crossover requires two separate adjustable cable towers with free cable handles. Low-cable-row has a low pulley and fixed bench; hammer-row requires rigid levers and a chest pad.",
    "A squat-rack holds a free bar; a smith-machine guides the bar on rails. A pull-up-bar has no moving assistance pad. Choose incline-bench when the backrest is tilted or upright. Hip-adduction uses inner-thigh pads for inward motion; hip-abduction uses outer-thigh pads for outward motion. Return both if a dual station is clearly visible.",
    "Catalog cues:",
    ...equipment.map(({ key, recognitionDescription }) => `${key}: ${recognitionDescription}`)
  ].join("\n");
  const content = provider === "nemotron"
    ? await recognizeWithNemotron(photo, prompt)
    : await recognizeWithOllama(photo, prompt, schema);
  let parsed;
  try {
    const json = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    parsed = schema.parse(JSON.parse(json));
  } catch {
    throw httpError(502, "Некорректный ответ модели");
  }
  const keys = [...new Set(parsed.equipmentKeys)];
  const alternative = similarLegMachines.get(keys[0]);
  if (keys.length === 1 && byKey.has(alternative)) keys.push(alternative);
  return keys.map((key) => ({ key, name: byKey.get(key).name }));
}

async function recognizeWithOllama(photo, prompt, schema) {
  const signal = AbortSignal.timeout(env.OLLAMA_TIMEOUT_MS);
  let response;
  let data;

  try {
    const options = env.OLLAMA_REQUIRE_GPU ? { ...inferenceOptions, num_gpu: 99 } : inferenceOptions;
    if (env.OLLAMA_REQUIRE_GPU) await ensureGpuModel(signal, options);
    response = await fetch(`${env.OLLAMA_BASE_URL.replace(/\/+$/, "")}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: env.OLLAMA_MODEL,
        stream: false,
        think: false,
        keep_alive: env.OLLAMA_KEEP_ALIVE,
        format: z.toJSONSchema(schema),
        messages: [
          { role: "system", content: prompt },
          { role: "user", content: "Classify the equipment in this photo.", images: [photo.toString("base64")] }
        ],
        options
      }),
      signal
    });
    if (response.ok) data = await response.json();
    else await response.body?.cancel();
  } catch (error) {
    if (signal.aborted) throw httpError(504, "Модель не успела обработать фотографию");
    if (error.status === 503) throw error;
    if (response?.ok) throw httpError(502, "Некорректный ответ модели");
    throw httpError(503, "Модель распознавания недоступна");
  }
  if (!response.ok) throw httpError(503, "Модель распознавания недоступна");

  if (typeof data?.total_duration === "number") {
    const seconds = (value) => typeof value === "number" ? Math.round(value / 1e6) / 1000 : null;
    console.info("Распознавание оборудования (сек.):", {
      total: seconds(data.total_duration),
      load: seconds(data.load_duration),
      prompt: seconds(data.prompt_eval_duration),
      generation: seconds(data.eval_duration)
    });
  }

  return data?.message?.content;
}

export async function recognizeEquipment(buffer, provider = "ollama") {
  const photo = await preparePhoto(buffer);
  const equipment = await getCatalogEquipment();
  if (!equipment.length) return [];

  const cacheKey = createHash("sha256").update(photo)
    .update(provider === "nemotron" ? `${nemotronModel}:${env.NVIDIA_API_KEY ? "nvidia" : "openrouter"}` : env.OLLAMA_MODEL)
    .update(JSON.stringify(equipment.map(({ key, name, recognitionDescription }) => [key, name, recognitionDescription])))
    .digest("hex");
  const cached = recognitionCache.get(cacheKey);
  if (cached?.expiresAt > Date.now()) return cached.candidates;
  recognitionCache.delete(cacheKey);

  const candidates = await recognizePhoto(photo, equipment, provider);
  if (candidates.length) {
    if (recognitionCache.size >= cacheLimit) recognitionCache.delete(recognitionCache.keys().next().value);
    recognitionCache.set(cacheKey, { candidates, expiresAt: Date.now() + cacheDurationMs });
  }
  return candidates;
}
