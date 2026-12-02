import { setTimeout as delay } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === "development" ? ["query", "warn", "error"] : ["warn", "error"]
});

export async function runSerializableTransaction(work) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction(work, { isolationLevel: "Serializable" });
    } catch (error) {
      if (attempt >= 2 || !["P2034", "P2002"].includes(error.code)) throw error;
      if (error.code === "P2034") await delay(100 * (attempt + 1));
    }
  }
}

