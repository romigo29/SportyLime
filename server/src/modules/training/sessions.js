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

export function sessionMuscleLoad(session) {
  const counts = new Map();
  for (const { exercise, setResults } of session.sessionExercises) {
    if (!setResults.length) continue;
    for (const { muscleGroup } of exercise.muscleGroups) {
      const current = counts.get(muscleGroup.id) ?? { id: muscleGroup.id, name: muscleGroup.name, sets: 0 };
      current.sets += setResults.length;
      counts.set(muscleGroup.id, current);
    }
  }
  return [...counts.values()].sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name, "ru"));
}

export function startSession(userId, id) {
  return runSerializableTransaction(async (db) => {
    const item = await db.scheduledWorkout.findFirst({ where: { id, ...ownedSchedule(userId) }, include: scheduleInclude });
    if (!item) throw httpError(404, "Занятие не найдено");
    if (item.cancelledAt || (item.session && item.session.status !== "in_progress")) {
      throw httpError(409, "Это занятие уже завершено или отменено");
    }
    if (item.session) return db.workoutSession.findUnique({ where: { id: item.session.id }, include: sessionInclude });
    return createSession(db, id, item.workout, new Date());
  });
}

function createSession(db, scheduledWorkoutId, workout, startedAt) {
  if (!workout.workoutExercises.length) throw httpError(409, "Добавьте упражнения в программу");

  // Snapshot the planned sets before a later edit can change this session.
  const create = workout.workoutExercises.map(({ id, workoutId, exercise, plannedSetDetails, ...planned }) => ({
    ...planned,
    ...(plannedSetDetails && { plannedSetDetails })
  }));
  return db.workoutSession.create({
    data: { scheduledWorkoutId, workoutTitle: workout.title, startedAt, sessionExercises: { create } },
    include: sessionInclude
  });
}

export function startWorkoutNow(userId, workoutId) {
  return runSerializableTransaction(async (db) => {
    const workout = await db.workout.findFirst({
      where: { id: workoutId, userId, status: "active" },
      include: { workoutExercises: { orderBy: { position: "asc" } } }
    });
    if (!workout) throw httpError(404, "Тренировка не найдена");

    const active = await db.workoutSession.findFirst({
      where: { status: "in_progress", scheduledWorkout: { workoutId, cancelledAt: null } },
      orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      include: sessionInclude
    });
    if (active) return active;

    const now = new Date();
    const scheduled = await db.scheduledWorkout.create({ data: { workoutId, scheduledAt: now } });
    return createSession(db, scheduled.id, workout, now);
  });
}

export async function getSession(userId, id, db = prisma) {
  const session = await db.workoutSession.findFirst({ where: { id, ...ownedSession(userId) }, include: sessionInclude });
  if (!session || session.status === "deleted") throw httpError(404, "Тренировка не найдена");
  return session;
}

export function deleteCompletedSession(userId, id) {
  return runSerializableTransaction(async (db) => {
    const session = await db.workoutSession.findFirst({
      where: { id, ...ownedSession(userId) }, select: { status: true }
    });
    if (!session) throw httpError(404, "Тренировка не найдена");
    if (session.status === "deleted") return { deleted: true };
    if (session.status !== "completed") throw httpError(409, "Из истории можно удалить только завершённую тренировку");
    await db.workoutSession.update({ where: { id }, data: { status: "deleted" } });
    return { deleted: true };
  });
}

export function plannedSetsFor(item) {
  return Array.from({ length: item.plannedSets }, (_, index) => item.plannedSetDetails?.[index] ?? {
    reps: item.plannedRepsBySet[index] ?? item.plannedReps,
    weight: item.plannedWeight == null ? null : Number(item.plannedWeight),
    durationSeconds: item.plannedDurationSeconds, distanceMeters: item.plannedDistanceMeters == null ? null : Number(item.plannedDistanceMeters),
    restSeconds: item.restSeconds
  });
}

export function sessionSetPlan(sets) {
  const first = sets[0];
  return {
    plannedSets: sets.length, plannedSetDetails: sets, plannedReps: first.reps, plannedWeight: first.weight,
    plannedDurationSeconds: first.durationSeconds, plannedDistanceMeters: first.distanceMeters, restSeconds: first.restSeconds,
    plannedRepsBySet: sets.every(({ reps }) => reps != null) ? sets.map(({ reps }) => reps) : []
  };
}

export function changeSessionExercise(userId, sessionId, itemId, change) {
  return runSerializableTransaction(async (db) => {
    const session = await getSession(userId, sessionId, db);
    if (session.status !== "in_progress") throw httpError(409, "Изменить можно только активную тренировку");
    const item = session.sessionExercises.find(({ id }) => id === itemId);
    if (!item || item.exerciseId !== change.exerciseId || item.plannedSets !== change.plannedSets || item.setResults.length) {
      throw httpError(409, "Состав тренировки изменился. Обновите страницу");
    }

    if (change.operation === "remove") {
      if (session.sessionExercises.length <= 1) throw httpError(400, "Оставьте хотя бы одно упражнение в тренировке");
      await db.sessionExercise.delete({ where: { id: itemId } });
      for (const following of session.sessionExercises.filter(({ position }) => position > item.position)) {
        await db.sessionExercise.update({ where: { id: following.id }, data: { position: { decrement: 1 } } });
      }
    } else if (change.operation === "replace") {
      const replacement = await db.exercise.findFirst({
        where: { id: change.replacementId, status: "active" },
        include: { muscleGroups: true, equipment: true }
      });
      const muscles = new Set(item.exercise.muscleGroups.map(({ muscleGroupId }) => muscleGroupId));
      if (!replacement || replacement.id === item.exerciseId ||
        !replacement.muscleGroups.some(({ muscleGroupId }) => muscles.has(muscleGroupId)) ||
        !replacement.equipment.every(({ equipmentKey }) => change.equipmentKeys.includes(equipmentKey))) {
        throw httpError(400, "Выберите упражнение на те же мышцы с доступным оборудованием");
      }
      const sets = plannedSetsFor(item).map(({ restSeconds }) => ({
        reps: null, weight: null, durationSeconds: null, distanceMeters: null, restSeconds
      }));
      await db.sessionExercise.delete({ where: { id: itemId } });
      await db.sessionExercise.create({ data: {
        sessionId, exerciseId: replacement.id, position: item.position, ...sessionSetPlan(sets)
      } });
    } else {
      const sets = plannedSetsFor(item);
      if (change.operation === "addSet") {
        if (sets.length >= 20) throw httpError(400, "В упражнении может быть до 20 подходов");
        sets.push(sets.at(-1));
      } else {
        if (sets.length <= 1 || change.setNumber > sets.length) throw httpError(400, "Оставьте хотя бы один подход в упражнении");
        sets.splice(change.setNumber - 1, 1);
      }
      await db.sessionExercise.update({ where: { id: itemId }, data: sessionSetPlan(sets) });
    }
    return getSession(userId, sessionId, db);
  });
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

export function listCompleted(userId, { from, to } = {}, db = prisma) {
  return db.workoutSession.findMany({
    where: { ...ownedSession(userId), status: "completed", endedAt: { gte: from, lt: to } },
    include: sessionInclude,
    orderBy: [{ endedAt: "desc" }, { id: "desc" }]
  });
}
