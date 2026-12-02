import { httpError } from "../../lib/http.js";
import { prisma, runSerializableTransaction } from "../../lib/prisma.js";
import { measurementMatches } from "./training.schemas.js";

const workoutInclude = {
  workoutExercises: { orderBy: { position: "asc" }, include: { exercise: true } }
};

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

export async function validateExercisePlan(db, exercises, previous = []) {
  const catalog = await db.exercise.findMany({ where: { id: { in: exercises.map((row) => row.exerciseId) } } });
  for (const [index, row] of exercises.entries()) {
    const exercise = catalog.find((item) => item.id === row.exerciseId);
    const wasIncluded = previous.some((item) => item.exerciseId === row.exerciseId);
    if (!exercise || (exercise.status !== "active" && !wasIncluded)) {
      throw httpError(400, `Упражнение №${index + 1} недоступно`);
    }
    const sets = row.sets ?? row.plannedSetDetails ?? [{
      reps: row.plannedReps, weight: row.plannedWeight,
      durationSeconds: row.plannedDurationSeconds, distanceMeters: row.plannedDistanceMeters
    }];
    const invalidSet = sets.findIndex((set) => !measurementMatches(exercise.measurementType, set));
    if (invalidSet !== -1) {
      throw httpError(400, `Проверьте нагрузку в подходе ${invalidSet + 1} упражнения «${exercise.name}»`);
    }
  }
}

export function listWorkouts(userId) {
  return prisma.workout.findMany({ where: { userId, status: "active" }, include: workoutInclude, orderBy: { updatedAt: "desc" } });
}

export async function saveWorkout(userId, input, id) {
  const { exercises, ...details } = input;
  return runSerializableTransaction(async (db) => {
    const existing = id ? await db.workout.findFirst({ where: { id, userId }, include: workoutInclude }) : null;
    if (id && !existing) throw httpError(404, "Тренировка не найдена");
    const create = exercisePlan(exercises);
    await validateExercisePlan(db, create, existing?.workoutExercises);
    if (!id) return db.workout.create({ data: { userId, ...details, workoutExercises: { create } }, include: workoutInclude });
    return db.workout.update({
      where: { id }, data: { ...details, workoutExercises: { deleteMany: {}, create } }, include: workoutInclude
    });
  });
}

export async function copyWorkout(db, userId, templateKey, title, description, exercises) {
  const previous = await db.workout.findFirst({ where: { userId, templateKey, status: "active" }, include: workoutInclude });
  return previous ?? db.workout.create({
    data: { userId, templateKey, title, description, workoutExercises: { create: exercisePlan(exercises) } },
    include: workoutInclude
  });
}
