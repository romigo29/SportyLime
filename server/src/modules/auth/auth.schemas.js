import { z } from "zod";
import { entityId } from "../../lib/http.js";

export const email = z
  .string()
  .trim()
  .email("Введите корректный email")
  .max(255, "Email слишком длинный")
  .transform((value) => value.toLowerCase());

export const password = z
  .string()
  .min(8, "Пароль должен содержать не менее 8 символов")
  .max(72, "Пароль должен содержать не более 72 символов")
  .regex(/[a-zа-яё]/i, "Добавьте в пароль букву")
  .regex(/\d/, "Добавьте в пароль цифру");

export const bodyWeightSchema = z.number().min(20, "Укажите массу тела от 20 до 700 кг")
  .max(700, "Укажите массу тела от 20 до 700 кг")
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.001, "Укажите не более двух знаков после запятой");

export const demographicFields = {
  sex: z.enum(["male", "female"], { error: "Укажите пол" }).nullish(),
  birthDate: z.iso.date({ error: "Укажите корректную дату рождения" })
    .refine((value) => value >= "0001-01-01" && value <= new Date().toISOString().slice(0, 10),
      "Укажите дату рождения не позднее сегодняшней")
    .transform((value) => new Date(value)).nullish()
};

export const registerSchema = z.object({
  firstName: z.string().trim().min(2, "Введите имя").max(100, "Имя слишком длинное"),
  email,
  password,
  ...demographicFields
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Введите пароль").max(256, "Пароль слишком длинный")
});

export const profileSetupSchema = z.object({
  experienceLevel: z.enum(["beginner", "intermediate", "advanced"]),
  trainingLocation: z.enum(["home", "gym", "both"]),
  preferredSessionsPerWeek: z.coerce.number().int().min(1).max(7),
  preferredDurationMinutes: z.coerce.number().int().min(15).max(180),
  primaryGoal: z.enum(["fitness", "strength", "muscle", "endurance", "weight"]).default("fitness"),
  trainingTypes: z.array(z.enum(["strength", "functional", "cardio", "stretching", "hiit"])).max(5).default([]).transform((types) => [...new Set(types)]),
  targetMuscleGroupIds: z.array(z.string().transform(entityId)).max(50).transform((ids) => [...new Set(ids)]).optional(),
  heightCm: z.number().int().min(50).max(270).nullable().optional()
});
