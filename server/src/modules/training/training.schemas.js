import { z } from "zod";
import { entityId } from "../../lib/http.js";
import { demographicFields, email, profileSetupSchema, registerSchema } from "../auth/auth.schemas.js";

export const id = z.string().transform(entityId);
const dateTime = z.iso.datetime({ offset: true, error: "Укажите дату и время" }).transform((value) => new Date(value));
const date = z.iso.date({ error: "Укажите корректную дату" }).transform((value) => new Date(value));
const integer = (max, min = 1) => z.number({ error: "Введите число" }).int().min(min).max(max);
const amount = (max, min = 0) => z.number({ error: "Введите число" }).min(min).max(max)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.001, "Укажите не более двух знаков после запятой");
const optional = (schema) => schema.nullish().transform((value) => value ?? null);
const text = (max) => z.string().trim().max(max);
const maxSets = 20;
const restSeconds = optional(integer(3600, 0));
const setValues = z.object({
  reps: optional(integer(999)),
  weight: optional(amount(9999)),
  durationSeconds: optional(integer(86400)),
  distanceMeters: optional(amount(999999, 0.01))
});

const fieldsByMeasurementType = {
  reps: ["reps"],
  weight_reps: ["reps", "weight"],
  reps_optional_weight: ["reps", "weight"],
  duration: ["durationSeconds"],
  distance_duration: ["durationSeconds", "distanceMeters"]
};
const measurementFields = Object.keys(setValues.shape);
const optionalMeasurementFields = ["weight", "distanceMeters"];

export const measurementTypes = Object.keys(fieldsByMeasurementType);

export function measurementMatches(type, values) {
  if (!Object.hasOwn(fieldsByMeasurementType, type)) return false;
  const allowedFields = fieldsByMeasurementType[type];
  return allowedFields.every((field) => optionalMeasurementFields.includes(field) || values[field] !== null) &&
    measurementFields.every((field) => allowedFields.includes(field) || values[field] === null);
}

export const bodyMeasurementNames = {
  bicepsLeft: "Обхват левого бицепса",
  bicepsRight: "Обхват правого бицепса",
  chest: "Обхват груди",
  waist: "Обхват талии",
  back: "Обхват спины",
  hips: "Обхват бедер",
  quadricepsLeft: "Обхват левого квадрицепса",
  quadricepsRight: "Обхват правого квадрицепса",
  calvesLeft: "Обхват левой икры",
  calvesRight: "Обхват правой икры"
};

export const profileSchema = profileSetupSchema.extend({
  ...demographicFields,
  firstName: registerSchema.shape.firstName,
  lastName: z.string().trim().max(100, "Фамилия слишком длинная"),
  email,
  weightKg: amount(700, 0.01).nullish(),
  bodyMeasurements: z.object(Object.fromEntries(
    Object.keys(bodyMeasurementNames).map((key) => [key, amount(1000, 0.01).optional()])
  )).optional()
});

const plannedSetsSchema = z.array(setValues.extend({ restSeconds })).min(1, "Добавьте хотя бы один подход").max(maxSets);

export const workoutSchema = z.object({
  title: text(150).min(1, "Введите название тренировки"),
  description: optional(text(2000)),
  exercises: z.array(z.object({
    exerciseId: id,
    sets: plannedSetsSchema.optional(),
    plannedSets: integer(maxSets).optional(),
    plannedReps: optional(integer(999)),
    plannedRepsBySet: z.array(integer(999)).max(maxSets).default([]),
    plannedWeight: optional(amount(9999)),
    plannedDurationSeconds: optional(integer(86400)),
    plannedDistanceMeters: optional(amount(999999, 0.01)),
    restSeconds
  }).refine(({ sets, plannedSets }) => sets || plannedSets, "Добавьте хотя бы один подход")
    .refine(({ sets, plannedSets, plannedRepsBySet }) => sets || !plannedRepsBySet.length || plannedRepsBySet.length === plannedSets,
    "Укажите число повторений для каждого подхода"
  )).min(1, "Добавьте хотя бы одно упражнение").max(30, "Можно добавить до 30 упражнений")
});

export const scheduleSchema = z.object({ workoutId: id, scheduledAt: dateTime });
export const weekPlanSchema = z.object({
  sessions: z.array(workoutSchema.extend({ scheduledAt: dateTime })).min(1).max(7)
});
export const rescheduleSchema = scheduleSchema.pick({ scheduledAt: true });

export const sessionSchema = z.object({
  feeling: integer(5),
  comment: optional(text(2000)),
  exercises: z.array(z.object({
    id,
    sets: z.array(setValues.extend({ setNumber: integer(maxSets) })).max(maxSets)
  })).min(1).max(30)
});

const expectedSessionExercise = z.object({ exerciseId: id, plannedSets: integer(maxSets) });
export const sessionExerciseChangeSchema = z.discriminatedUnion("operation", [
  expectedSessionExercise.extend({ operation: z.literal("replace"), replacementId: id,
    equipmentKeys: z.array(z.string().trim().min(1).max(40)).max(50).default([]) }),
  expectedSessionExercise.extend({ operation: z.literal("remove") }),
  expectedSessionExercise.extend({ operation: z.literal("addSet") }),
  expectedSessionExercise.extend({ operation: z.literal("removeSet"), setNumber: integer(maxSets) })
]);

export const goalSchema = z.object({
  title: text(150).min(1, "Введите название цели"),
  goalType: z.enum(["weekly", "metric", "exercise"]),
  metricTypeId: optional(id),
  exerciseId: optional(id),
  startValue: optional(amount(99999999)),
  targetValue: amount(99999999, 0.01),
  startDate: date,
  targetDate: optional(date)
}).superRefine((data, context) => {
  const fail = (message) => context.addIssue({ code: "custom", message });
  if (data.targetDate && data.targetDate < data.startDate) fail("Дата окончания должна быть не раньше даты начала");
  if (data.goalType === "metric" && !data.metricTypeId) fail("Выберите показатель тела");
  if (data.goalType === "metric" && data.startValue === null) fail("Укажите исходное значение");
  if (data.goalType === "exercise" && !data.exerciseId) fail("Выберите упражнение");
  if (data.goalType === "weekly" && (!Number.isInteger(data.targetValue) || data.targetValue > 70)) {
    fail("Укажите целое число тренировок от 1 до 70");
  }
});

export const progressSchema = z.object({
  recordedAt: dateTime.default(() => new Date()),
  values: z.array(z.object({ metricTypeId: id, value: amount(1000, 0.01) })).min(1, "Добавьте хотя бы один замер").max(12)
});

export const periodSchema = z.object({
  from: dateTime.optional(),
  to: dateTime.optional(),
  timeZone: z.string().max(80).default("UTC")
}).refine(({ from, to }) => !from || !to || from < to, "Дата окончания должна быть позже даты начала");

export const loadWeekSchema = z.object({ from: dateTime, to: dateTime, timeZone: z.string().max(80) });
export const loadDecisionSchema = loadWeekSchema.extend({
  groupId: id, scheduleId: id, rowId: id, beforeSets: integer(maxSets),
  direction: z.enum(["increase", "decrease"]), decision: z.enum(["accepted", "rejected"])
});

export const workoutTemplateSchema = workoutSchema.extend({
  level: profileSetupSchema.shape.experienceLevel,
  location: profileSetupSchema.shape.trainingLocation,
  type: z.enum(["strength", "functional", "cardio", "stretching", "hiit"]),
  goals: z.array(profileSetupSchema.shape.primaryGoal.unwrap()).max(5)
    .transform((goals) => [...new Set(goals)]),
  minutes: integer(180, 15),
  weekly: integer(7),
  exercises: z.array(z.object({ exerciseId: id, sets: plannedSetsSchema }))
    .min(1, "Добавьте хотя бы одно упражнение").max(30, "Можно добавить до 30 упражнений")
});
