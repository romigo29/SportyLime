import { httpError } from "../../lib/http.js";
import { prisma, runSerializableTransaction } from "../../lib/prisma.js";
import { exerciseInclude } from "./catalog.js";
import { ownedSchedule, scheduleInclude } from "./schedule.js";
import { measurementMatches } from "./training.schemas.js";

const sessionInclude = {
  scheduledWorkout: { include: { workout: { select: { title: true } } } },
  sessionExercises: {
    orderBy: { position: "asc" },
    include: { exercise: { include: exerciseInclude }, setResults: { orderBy: { setNumber: "asc" } } }
  }
};

const ownedSession = (userId) => ({ scheduledWorkout: ownedSchedule(userId) });

export function startSession(userId, id) {
  return runSerializableTransaction(async (db) => {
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
  return runSerializableTransaction(async (db) => {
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
  return runSerializableTransaction(async (db) => {
    const session = await getSession(userId, id, db);
    if (session.status === "cancelled") return session;
    if (session.status !== "in_progress") throw httpError(409, "Выполненная тренировка уже записана в историю");
    await db.setResult.deleteMany({ where: { sessionExercise: { sessionId: id } } });
    return db.workoutSession.update({
      where: { id }, data: { endedAt: new Date(), status: "cancelled" }, include: sessionInclude
    });
  });
}

export function listCompleted(userId, { from, to } = {}) {
  return prisma.workoutSession.findMany({
    where: { ...ownedSession(userId), status: "completed", endedAt: { gte: from, lt: to } },
    include: sessionInclude,
    orderBy: [{ endedAt: "desc" }, { id: "desc" }]
  });
}
