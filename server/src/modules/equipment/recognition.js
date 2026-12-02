import sharp from "sharp";
import { z } from "zod";
import { env } from "../../config/env.js";
import { httpError } from "../../lib/http.js";
import { getCatalogEquipment } from "../training/catalog.js";

const similarLegMachines = new Map([
  ["hack-squat", "leg-press"],
  ["leg-press", "hack-squat"]
]);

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

async function recognizePhoto(photo, equipment) {
  const byKey = new Map(equipment.map((item) => [item.key, item]));
  const schema = z.strictObject({ equipmentKeys: z.array(z.enum([...byKey.keys()])).max(3) });
  const prompt = [
    "Identify clearly visible gym equipment. Return up to three catalog keys in equipmentKeys, main subject first.",
    "Choose one specific type per machine. A combination station may have multiple types if their distinct setups are visible. Ignore integrated parts, labels and instructions.",
    "Only identify a barbell if a long two-handed bar is visible. Weight plates, stacked plates and rack pegs are insufficient. Return an empty array if no type is clear.",
    "For angled leg machines, choose hack-squat only if two shoulder pads sit above the sliding backrest. Choose leg-press when the raised footplate slides toward the fixed seat at the lower end.",
    "Catalog key and visual cues:",
    ...equipment.map(({ key, recognitionDescription }) => `${key}: ${recognitionDescription}`)
  ].join("\n");
  const signal = AbortSignal.timeout(env.OLLAMA_TIMEOUT_MS);
  let response;
  let data;

  try {
    response = await fetch(`${env.OLLAMA_BASE_URL.replace(/\/+$/, "")}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: env.OLLAMA_MODEL,
        stream: false,
        format: z.toJSONSchema(schema),
        messages: [
          { role: "system", content: prompt },
          { role: "user", content: "Classify the equipment in this photo.", images: [photo.toString("base64")] }
        ],
        options: { temperature: 0, num_ctx: 4096, num_predict: 96 }
      }),
      signal
    });
    if (response.ok) data = await response.json();
    else await response.body?.cancel();
  } catch {
    if (signal.aborted) throw httpError(504, "Модель не успела обработать фотографию");
    if (response?.ok) throw httpError(502, "Некорректный ответ модели");
    throw httpError(503, "Модель распознавания недоступна");
  }
  if (!response.ok) throw httpError(503, "Модель распознавания недоступна");

  let parsed;
  try {
    parsed = schema.parse(JSON.parse(data?.message?.content));
  } catch {
    throw httpError(502, "Некорректный ответ модели");
  }
  const keys = [...new Set(parsed.equipmentKeys)];
  const alternative = similarLegMachines.get(keys[0]);
  if (keys.length === 1 && byKey.has(alternative)) keys.push(alternative);
  return keys.map((key) => ({ key, name: byKey.get(key).name }));
}

export async function recognizeEquipment(buffer) {
  const photo = await preparePhoto(buffer);
  const equipment = await getCatalogEquipment();
  return equipment.length ? recognizePhoto(photo, equipment) : [];
}
