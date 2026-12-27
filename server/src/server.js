import { app } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./lib/prisma.js";
import { warmupEquipmentModel } from "./modules/equipment/recognition.js";

let warmupTimer;
let stopping = false;
async function warmup() {
  try {
    await warmupEquipmentModel();
    console.info("Модель распознавания загружена");
  } catch {
    if (!stopping) warmupTimer = setTimeout(warmup, 30_000).unref();
  }
}
const server = app.listen(env.PORT, () => {
  console.log(`API запущен на порту ${env.PORT}`);
  void warmup();
});

async function shutdown(signal) {
  stopping = true;
  clearTimeout(warmupTimer);
  console.log(`Получен ${signal}, завершение работы`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

