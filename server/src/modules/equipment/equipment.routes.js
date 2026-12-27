import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import { endpoint, httpError } from "../../lib/http.js";
import { recognizeEquipment } from "./recognition.js";

export const equipmentRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 + 1, files: 1, fields: 0 }
}).single("image");

function receivePhoto(req, res, next) {
  if (!req.is("multipart/form-data")) {
    return next(httpError(415, "Отправьте фотографию как файл"));
  }
  upload(req, res, (error) => {
    if (error?.code === "LIMIT_FILE_SIZE") return next(httpError(413, "Размер фото должен быть до 5 МБ"));
    if (error || !req.file?.size) return next(httpError(400, "Выберите один файл с фотографией"));
    next();
  });
}

let processing = false;

equipmentRouter.post("/recognize",
  rateLimit({
    windowMs: 60_000,
    limit: 10,
    keyGenerator: (req) => String(req.userId),
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Слишком много попыток. Попробуйте через минуту" }
  }),
  receivePhoto,
  endpoint(async (req) => {
    if (req.query.provider !== undefined && req.query.provider !== "ollama") throw httpError(400, "Неизвестная модель распознавания");
    if (req.query.fresh !== undefined && req.query.fresh !== "true") throw httpError(400, "Некорректный параметр повторного распознавания");
    if (processing) throw httpError(429, "Модель занята. Попробуйте ещё раз через несколько секунд");

    processing = true;
    try {
      const started = performance.now();
      let source = "model";
      const candidates = await recognizeEquipment(req.file.buffer, {
        bypassCache: req.query.fresh === "true",
        onSource: (value) => { source = value; }
      });
      return { candidates, source, durationMs: Math.round(performance.now() - started) };
    } finally {
      processing = false;
    }
  })
);
