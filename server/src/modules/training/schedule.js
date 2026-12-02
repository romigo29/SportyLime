import { httpError } from "../../lib/http.js";
import { prisma, runSerializableTransaction } from "../../lib/prisma.js";
import { exerciseInclude } from "./catalog.js";

export const scheduleInclude = {
  workout: {
    include: { workoutExercises: { orderBy: { position: "asc" }, include: { exercise: { include: exerciseInclude } } } }
  },
  session: { select: { id: true, status: true } }
};

export const ownedSchedule = (userId) => ({ workout: { userId } });

export function listSchedule(userId, period) {
  return prisma.scheduledWorkout.findMany({
    where: { ...ownedSchedule(userId), scheduledAt: { gte: period.from, lt: period.to },
      OR: [{ session: null }, { session: { status: { not: "deleted" } } }] },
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
  return runSerializableTransaction(async (db) => {
    const item = await db.scheduledWorkout.findFirst({ where: { id, ...ownedSchedule(userId) }, include: { session: true } });
    if (!item) throw httpError(404, "Занятие не найдено");
    if (item.cancelledAt || item.session) throw httpError(409, "Изменить можно только запланированное занятие");
    return db.scheduledWorkout.update({ where: { id }, data, include: scheduleInclude });
  });
}
