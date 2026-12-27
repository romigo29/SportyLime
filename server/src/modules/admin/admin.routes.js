import { Router } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma, runSerializableTransaction } from "../../lib/prisma.js";
import { endpoint, entityId, httpError, validate } from "../../lib/http.js";
import { demographicFields, email, password, registerSchema } from "../auth/auth.schemas.js";
import { profileUserSelect } from "../auth/auth.service.js";
import { exerciseInclude } from "../training/catalog.js";
import { id, measurementTypes, workoutTemplateSchema } from "../training/training.schemas.js";

import { templateInclude } from "../training/recommendations.js";
import { validateExercisePlan } from "../training/workouts.js";
import { getDemographics } from "./demographics.js";
import { activityFilters, getActivity } from "./activity.js";

export const adminRouter = Router();

const userSchema = z.object({
  ...demographicFields,
  firstName: registerSchema.shape.firstName,
  lastName: z.string().trim().max(100),
  email,
  password: password.optional(),
  role: z.enum(["client", "admin"]),
  status: z.enum(["active", "onboarding", "blocked"])
});

const mediaSchema = z.object({
  mediaType: z.enum(["image", "video"]),
  url: z.string().trim().max(1000).transform((value) => value.startsWith("exercise-demos/") ? `/${value}` : value).refine((value) => {
    if (/^\/exercise-demos\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:png|jpe?g|gif|webp|avif|svg|mp4|webm|ogv)$/i.test(value)) return true;
    try { return new URL(value).protocol === "https:"; } catch { return false; }
  }, "Введите HTTPS-ссылку или путь к файлу в /exercise-demos/"),
  caption: z.string().trim().max(255).optional()
});

const exerciseSchema = z.object({
  name: z.string().trim().min(1, "Введите название упражнения").max(150),
  description: z.string().trim().min(1, "Добавьте описание").max(4000),
  instructions: z.string().trim().min(1, "Добавьте инструкцию").max(8000),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]),
  measurementType: z.enum(measurementTypes),
  muscleGroupIds: z.array(id).max(8),
  media: z.array(mediaSchema).max(8)
});

adminRouter.get("/", endpoint(async () => {
  const [users, exercises, muscleGroups, templates, workouts, completed, measurements] = await Promise.all([
    prisma.user.findMany({ where: { deletedAt: null }, select: { ...profileUserSelect, failedLoginAttempts: true }, orderBy: { id: "desc" } }),
    prisma.exercise.findMany({ where: { status: "active" }, include: exerciseInclude, orderBy: { name: "asc" } }),
    prisma.muscleGroup.findMany({ orderBy: { name: "asc" } }),
    prisma.workoutTemplate.findMany({ include: templateInclude, orderBy: [{ title: "asc" }, { key: "asc" }] }),
    prisma.workout.count(),
    prisma.workoutSession.count({ where: { status: "completed" } }),
    prisma.progressRecord.count()
  ]);
  return { users, exercises, muscleGroups, templates, stats: { workouts, completed, measurements } };
}));

adminRouter.get("/statistics/demographics", endpoint(getDemographics));
adminRouter.get("/statistics/activity", endpoint((req) => getActivity(validate(activityFilters, req.query))));

adminRouter.post("/users", endpoint(async (req) => {
  const { password: secret, ...data } = validate(userSchema, req.body);
  if (!secret) throw httpError(400, "Введите пароль нового пользователя");
  return prisma.user.create({ data: { ...data, passwordHash: await bcrypt.hash(secret, 12) }, select: profileUserSelect });
}, 201));

adminRouter.put("/users/:id", endpoint(async (req) => {
  const userId = entityId(req.params.id);
  const { password: secret, ...data } = validate(userSchema, req.body);
  if (userId === req.userId && (data.role !== "admin" || data.status !== "active")) {
    throw httpError(400, "Текущая учётная запись должна оставаться активным администратором");
  }
  if (secret) data.passwordHash = await bcrypt.hash(secret, 12);
  return prisma.user.update({ where: { id: userId, deletedAt: null }, data, select: profileUserSelect });
}));

adminRouter.delete("/users/:id", endpoint(async (req) => {
  const userId = entityId(req.params.id);
  if (userId === req.userId) throw httpError(400, "Текущую учётную запись удалить нельзя");
  return prisma.user.update({
    where: { id: userId, deletedAt: null },
    data: { deletedAt: new Date(), status: "blocked" },
    select: profileUserSelect
  });
}));

async function saveExercise(input, exerciseId) {
  const { muscleGroupIds, media, ...details } = input;
  const ids = [...new Set(muscleGroupIds)];
  const muscles = ids.map((muscleGroupId) => ({ muscleGroupId }));
  const files = media.map((item, sortOrder) => ({ ...item, sortOrder }));
  return runSerializableTransaction(async (db) => {
    if (await db.muscleGroup.count({ where: { id: { in: ids } } }) !== ids.length) {
      throw httpError(400, "Выбрана неизвестная группа мышц");
    }
    if (!exerciseId) {
      return db.exercise.create({
        data: { ...details, muscleGroups: { create: muscles }, media: { create: files } }, include: exerciseInclude
      });
    }
    const current = await db.exercise.findUnique({
      where: { id: exerciseId, status: "active" },
      include: { _count: { select: { workoutExercises: true, sessionExercises: true, goals: true, templateExercises: true } } }
    });
    if (!current) throw httpError(404, "Упражнение не найдено");
    if (current.measurementType !== details.measurementType &&
        (current.catalogKey || Object.values(current._count).some(Boolean))) {
      throw httpError(409, "Способ измерения используется в программах или результатах");
    }
    return db.exercise.update({
      where: { id: exerciseId },
      data: { ...details, muscleGroups: { deleteMany: {}, create: muscles }, media: { deleteMany: {}, create: files } },
      include: exerciseInclude
    });
  });
}

adminRouter.post("/exercises", endpoint((req) => saveExercise(validate(exerciseSchema, req.body)), 201));
adminRouter.put("/exercises/:id", endpoint((req) => saveExercise(validate(exerciseSchema, req.body), entityId(req.params.id))));
adminRouter.delete("/exercises/:id", endpoint((req) => (
  prisma.exercise.update({ where: { id: entityId(req.params.id), status: "active" }, data: { status: "archived" } })
)));

function saveTemplate({ exercises, ...details }, key) {
  return runSerializableTransaction(async (db) => {
    await validateExercisePlan(db, exercises);
    const create = exercises.map((exercise, index) => ({ ...exercise, position: index + 1 }));
    if (!key) {
      return db.workoutTemplate.create({
        data: { ...details, exercises: { create } }, include: templateInclude
      });
    }
    await db.workoutTemplateExercise.deleteMany({ where: { templateKey: key } });
    return db.workoutTemplate.update({
      where: { key }, data: { ...details, exercises: { create } }, include: templateInclude
    });
  });
}

adminRouter.post("/templates", endpoint((req) => saveTemplate(validate(workoutTemplateSchema, req.body)), 201));
adminRouter.put("/templates/:key", endpoint((req) => saveTemplate(validate(workoutTemplateSchema, req.body), req.params.key)));
adminRouter.delete("/templates/:key", endpoint((req) => runSerializableTransaction(async (db) => {
  const key = req.params.key;
  await db.workout.updateMany({ where: { templateKey: key }, data: { templateKey: null } });
  return db.workoutTemplate.delete({ where: { key } });
})));
