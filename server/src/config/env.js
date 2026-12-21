import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  OLLAMA_BASE_URL: z.url({ protocol: /^https?$/ }).default("http://localhost:11434"),
  OLLAMA_MODEL: z.string().min(1).default("qwen3-vl:4b-instruct"),
  OLLAMA_TIMEOUT_MS: z.coerce.number().int().positive().max(240_000).default(240_000),
  OLLAMA_KEEP_ALIVE: z.string().regex(/^\d+[smh]$/).default("5m"),
  OLLAMA_REQUIRE_GPU: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  OPENROUTER_API_KEY: z.string().trim().optional(),
  NVIDIA_API_KEY: z.string().trim().optional(),
  GOOGLE_CALENDAR_CLIENT_ID: z.string().optional(),
  GOOGLE_CALENDAR_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CALENDAR_TOKEN_KEY: z.string().optional()
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Некорректные переменные окружения:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

