import { setTimeout as delay } from "node:timers/promises";
import { prisma } from "../../lib/prisma.js";
import { httpError } from "../../lib/http.js";
import { exerciseInclude } from "./catalog.js";

const workoutInclude = {
  workoutExercises: { orderBy: { position: "asc" }, include: { exercise: true } }
};

export const scheduleInclude = {
  workout: {
    include: { workoutExercises: { orderBy: { position: "asc" }, include: { exercise: { include: exerciseInclude } } } }
  },
  session: { select: { id: true, status: true } }
};

const sessionInclude = {
  scheduledWorkout: { include: { workout: { select: { title: true } } } },
  sessionExercises: {
    orderBy: { position: "asc" },
    include: { exercise: { include: exerciseInclude }, setResults: { orderBy: { setNumber: "asc" } } }
  }
};

const ownedSchedule = (userId) => ({ workout: { userId } });
const ownedSession = (userId) => ({ scheduledWorkout: ownedSchedule(userId) });

async function atomic(work) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction(work, { isolationLevel: "Serializable" });
    } catch (error) {
      if (attempt >= 2 || !["P2034", "P2002"].includes(error.code)) throw error;
      if (error.code === "P2034") await delay(100 * (attempt + 1));
    }
  }
}

export function measurementMatches(type, values) {
  const present = (key) => values[key] !== null;
  const fields = ["reps", "weight", "durationSeconds", "distanceMeters"];
  const allowed = {
    reps: ["reps"],
    weight_reps: ["reps", "weight"],
    reps_optional_weight: ["reps", "weight"],
    duration: ["durationSeconds"],
    distance_duration: ["durationSeconds", "distanceMeters"]
  }[type];
  const required = allowed?.filter((key) => !["weight", "distanceMeters"].includes(key));
  return Boolean(required?.every(present) && fields.every((key) => allowed.includes(key) || !present(key)));
}

function exercisePlan(exercises) {
  return exercises.map(({ sets, ...exercise }, index) => {
    const position = index + 1;
    if (!sets) return { ...exercise, position, plannedReps: exercise.plannedRepsBySet?.[0] ?? exercise.plannedReps };

    // Keep the first set available to clients that use the original scalar fields.
    const first = sets[0];
    return {
      exerciseId: exercise.exerciseId, position, plannedSets: sets.length, plannedSetDetails: sets,
      plannedReps: first.reps, plannedWeight: first.weight, plannedDurationSeconds: first.durationSeconds,
      plannedDistanceMeters: first.distanceMeters, restSeconds: first.restSeconds,
      plannedRepsBySet: sets.every(({ reps }) => reps !== null) ? sets.map(({ reps }) => reps) : []
    };
  });
}

export function listWorkouts(userId) {
  return prisma.workout.findMany({ where: { userId, status: "active" }, include: workoutInclude, orderBy: { updatedAt: "desc" } });
}

export async function saveWorkout(userId, input, id) {
  const { exercises, ...details } = input;
  return atomic(async (db) => {
    const existing = id ? await db.workout.findFirst({ where: { id, userId }, include: workoutInclude }) : null;
    if (id && !existing) throw httpError(404, "Тренировка не найдена");
    const catalog = await db.exercise.findMany({ where: { id: { in: exercises.map((row) => row.exerciseId) } } });
    const create = exercisePlan(exercises);
    for (const [index, row] of create.entries()) {
      const exercise = catalog.find((item) => item.id === row.exerciseId);
      const wasIncluded = existing?.workoutExercises.some((item) => item.exerciseId === row.exerciseId);
      if (!exercise || (exercise.status !== "active" && !wasIncluded)) {
        throw httpError(400, `Упражнение №${index + 1} недоступно`);
      }
      const sets = row.plannedSetDetails ?? [{
        reps: row.plannedReps, weight: row.plannedWeight,
        durationSeconds: row.plannedDurationSeconds, distanceMeters: row.plannedDistanceMeters
      }];
      const invalidSet = sets.findIndex((set) => !measurementMatches(exercise.measurementType, set));
      if (invalidSet !== -1) {
        throw httpError(400, `Проверьте нагрузку в подходе ${invalidSet + 1} упражнения «${exercise.name}»`);
      }
    }
    if (!id) return db.workout.create({ data: { userId, ...details, workoutExercises: { create } }, include: workoutInclude });
    return db.workout.update({
      where: { id }, data: { ...details, workoutExercises: { deleteMany: {}, create } }, include: workoutInclude
    });
  });
}

export function copyWorkout(userId, templateKey, title, description, exercises) {
  return atomic(async (db) => {
    const previous = await db.workout.findFirst({ where: { userId, templateKey, status: "active" }, include: workoutInclude });
    return previous ?? db.workout.create({
      data: { userId, templateKey, title, description, workoutExercises: { create: exercisePlan(exercises) } },
      include: workoutInclude
    });
  });
}

export function listSchedule(userId, period) {
  return prisma.scheduledWorkout.findMany({
    where: { ...ownedSchedule(userId), scheduledAt: { gte: period.from, lt: period.to } },
    include: scheduleInclude,
    orderBy: { scheduledAt: "asc" }
  });
}

export async function createSchedule(userId, { workoutId, scheduledAt }) {
  const workout = await prisma.workout.findFirst({ where: { id: workoutId, userId, status: "active" } });
  if (!workout) throw httpError(404, "Тренировка не найдена");
  return prisma.scheduledWorkout.create({ data: { workoutId, scheduledAt }, include: scheduleInclude });
}

export function changeSchedule(userId, id, data) {
  return atomic(async (db) => {
    const item = await db.scheduledWorkout.findFirst({ where: { id, ...ownedSchedule(userId) }, include: { session: true } });
    if (!item) throw httpError(404, "Занятие не найдено");
    if (item.cancelledAt || item.session) throw httpError(409, "Изменить можно только запланированное занятие");
    return db.scheduledWorkout.update({ where: { id }, data, include: scheduleInclude });
  });
}

export function startSession(userId, id) {
  return atomic(async (db) => {
    const item = await db.scheduledWorkout.findFirst({ where: { id, ...ownedSchedule(userId) }, include: scheduleInclude });
    if (!item) throw httpError(404, "Занятие не найдено");
    if (item.cancelledAt || (item.session && item.session.status !== "in_progress")) {
      throw httpError(409, "Это занятие уже завершено или отменено");
    }
    if (item.session) return db.workoutSession.findUnique({ where: { id: item.session.id }, include: sessionInclude });
    if (!item.workout.workoutExercises.length) throw httpError(409, "Добавьте упражнения в программу");

    // Snapshot the planned sets before a later edit can change this session.
    const create = item.workout.workoutExercises.map(({ id, workoutId, exercise, plannedSetDetails, ...planned }) => ({
      ...planned,
      ...(plannedSetDetails && { plannedSetDetails })
    }));
    return db.workoutSession.create({
      data: { scheduledWorkoutId: id, workoutTitle: item.workout.title, startedAt: new Date(), sessionExercises: { create } },
      include: sessionInclude
    });
  });
}

export async function getSession(userId, id, db = prisma) {
  const session = await db.workoutSession.findFirst({ where: { id, ...ownedSession(userId) }, include: sessionInclude });
  if (!session) throw httpError(404, "Тренировка не найдена");
  return session;
}

export function finishSession(userId, id, { exercises, feeling, comment }) {
  return atomic(async (db) => {
    const session = await getSession(userId, id, db);
    if (session.status === "completed") return session;
    if (session.status !== "in_progress") throw httpError(409, "Эта тренировка отменена");
    const results = new Map(exercises.map((item) => [item.id, item.sets]));
    if (results.size !== exercises.length || results.size !== session.sessionExercises.length ||
        !session.sessionExercises.every((item) => results.has(item.id))) {
      throw httpError(400, "Результаты должны соответствовать упражнениям тренировки");
    }
    if (!exercises.some((item) => item.sets.length)) throw httpError(400, "Отметьте хотя бы один выполненный подход");

    for (const item of session.sessionExercises) {
      const sets = results.get(item.id);
      if (new Set(sets.map((row) => row.setNumber)).size !== sets.length ||
          sets.some((row) => row.setNumber > item.plannedSets || !measurementMatches(item.exercise.measurementType, row))) {
        throw httpError(400, `Проверьте результаты упражнения «${item.exercise.name}»`);
      }
    }

    for (const item of session.sessionExercises) {
      const sets = results.get(item.id);
      await db.sessionExercise.update({
        where: { id: item.id },
        data: { status: sets.length ? "completed" : "skipped", setResults: { create: sets } }
      });
    }
    return db.workoutSession.update({
      where: { id }, data: { endedAt: new Date(), status: "completed", feeling, comment }, include: sessionInclude
    });
  });
}

export function cancelSession(userId, id) {
  return atomic(async (db) => {
    const session = await getSession(userId, id, db);
    if (session.status === "cancelled") return session;
    if (session.status !== "in_progress") throw httpError(409, "Выполненная тренировка уже записана в историю");
    await db.setResult.deleteMany({ where: { sessionExercise: { sessionId: id } } });
    return db.workoutSession.update({
      where: { id }, data: { endedAt: new Date(), status: "cancelled" }, include: sessionInclude
    });
  });
}

export function listCompleted(userId, { from, to } = {}, db = prisma) {
  return db.workoutSession.findMany({
    where: { ...ownedSession(userId), status: "completed", endedAt: { gte: from, lt: to } },
    include: sessionInclude,
    orderBy: [{ endedAt: "desc" }, { id: "desc" }]
  });
}
