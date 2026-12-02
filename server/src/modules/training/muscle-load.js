import { httpError } from "../../lib/http.js";
import { prisma, runSerializableTransaction } from "../../lib/prisma.js";
import { dates } from "./progress.js";
import { ownedSchedule, scheduleInclude } from "./schedule.js";
import { listCompleted, plannedSetsFor, sessionSetPlan } from "./sessions.js";

const dayMs = 86400000;
const isoDay = (date) => date.toISOString().slice(0, 10);
const upcomingSlot = (item, now) => !item.session && item.scheduledAt > now;
const slotKey = (scheduleId, position) => `${scheduleId}/${position}`;

function weekRange({ from, to, timeZone }) {
  const calendar = dates(timeZone);
  const start = new Date(calendar.day(from));
  const end = isoDay(new Date(start.getTime() + 7 * dayMs));
  if (start.getUTCDay() !== 1 || calendar.day(new Date(from.getTime() - 1)) === isoDay(start) ||
      calendar.day(to) !== end || calendar.day(new Date(to.getTime() - 1)) === end) {
    throw httpError(400, "Выберите полную неделю с понедельника по воскресенье");
  }
  return { calendar, start, end };
}

function recommendations(groups, scheduled, decisions, now) {
  const decidedGroups = new Set(decisions.map(({ muscleGroupId }) => muscleGroupId));
  const usedSlots = new Set(decisions.map(({ scheduleId, position }) => slotKey(scheduleId, position)));
  const upcoming = scheduled.filter((item) => upcomingSlot(item, now));
  const items = [];
  const differences = [...groups].sort((a, b) => Math.abs(b.actual - b.elapsedPlan) - Math.abs(a.actual - a.elapsedPlan));
  for (const group of differences) {
    const difference = group.actual - group.elapsedPlan;
    if (!group.elapsedPlan || !difference || decidedGroups.has(group.id)) continue;
    const increase = difference < 0;
    for (const item of upcoming) {
      const row = item.workout.workoutExercises.find((exercise) => (
        exercise.exercise.status === "active" &&
        exercise.exercise.muscleGroups.some(({ muscleGroupId }) => muscleGroupId === group.id) &&
        (increase ? exercise.plannedSets < 20 : exercise.plannedSets > 1) &&
        !usedSlots.has(slotKey(item.id, exercise.position))
      ));
      if (!row) continue;
      usedSlots.add(slotKey(item.id, row.position));
      items.push({
        groupId: group.id, name: group.name, actual: group.actual, elapsedPlan: group.elapsedPlan,
        direction: increase ? "increase" : "decrease", scheduleId: item.id, rowId: row.id,
        position: row.position, beforeSets: row.plannedSets, afterSets: row.plannedSets + (increase ? 1 : -1),
        scheduledAt: item.scheduledAt, workoutName: item.workout.title, exerciseName: row.exercise.name,
        otherMuscles: row.exercise.muscleGroups.filter(({ muscleGroupId }) => muscleGroupId !== group.id)
          .map(({ muscleGroup }) => muscleGroup.name)
      });
      break;
    }
  }
  return items;
}

export async function getWeeklyMuscleLoad(userId, period, db = prisma) {
  const { calendar, start, end } = weekRange(period);
  const [scheduled, completed, decisions] = await Promise.all([
    db.scheduledWorkout.findMany({
      where: { ...ownedSchedule(userId), scheduledAt: { gte: period.from, lt: period.to }, cancelledAt: null },
      include: scheduleInclude, orderBy: [{ scheduledAt: "asc" }, { id: "asc" }]
    }),
    listCompleted(userId, period, db),
    db.trainingLoadDecision.findMany({ where: { userId, weekStart: start } })
  ]);
  const groups = new Map();
  function count(exercise, sets, field) {
    for (const { muscleGroup } of exercise.muscleGroups) {
      const group = groups.get(muscleGroup.id) ?? { id: muscleGroup.id, name: muscleGroup.name, planned: 0, actual: 0, elapsedPlan: 0 };
      group[field] += sets;
      groups.set(group.id, group);
    }
  }

  const today = isoDay(calendar.today);
  const now = new Date();
  const validSchedule = scheduled.filter((item) => !["cancelled", "deleted"].includes(item.session?.status));
  for (const item of validSchedule) {
    const elapsed = item.session?.status === "completed" || calendar.day(item.scheduledAt) < today;
    for (const row of item.workout.workoutExercises) {
      count(row.exercise, row.plannedSets, "planned");
      if (elapsed) count(row.exercise, row.plannedSets, "elapsedPlan");
    }
  }
  for (const session of completed) {
    for (const row of session.sessionExercises) {
      if (row.setResults.length) count(row.exercise, row.setResults.length, "actual");
    }
  }
  const rows = [...groups.values()].sort((a, b) => Math.max(b.planned, b.actual) - Math.max(a.planned, a.actual) ||
    a.name.localeCompare(b.name, "ru"));
  return { groups: rows, decisions, recommendations: isoDay(start) <= today && today < end ?
    recommendations(rows, validSchedule, decisions, now) : [] };
}

export function decideMuscleLoad(userId, input) {
  const { start } = weekRange(input);
  return runSerializableTransaction(async (db) => {
    const key = { userId, weekStart: start, muscleGroupId: input.groupId };
    const previous = await db.trainingLoadDecision.findUnique({ where: { userId_weekStart_muscleGroupId: key } });
    if (previous?.decision === input.decision) return previous;
    if (previous) throw httpError(409, "По этой рекомендации решение уже принято");
    const { recommendations: current } = await getWeeklyMuscleLoad(userId, input, db);
    const match = current.find((item) => item.groupId === input.groupId && item.scheduleId === input.scheduleId &&
      item.rowId === input.rowId && item.direction === input.direction && item.beforeSets === input.beforeSets);
    if (!match) throw httpError(409, "Рекомендация изменилась. Обновите сводку недели");
    if (input.decision === "accepted") {
      const slot = await db.scheduledWorkout.findFirst({
        where: { id: match.scheduleId, ...ownedSchedule(userId), cancelledAt: null, scheduledAt: { gt: new Date() }, session: null },
        include: scheduleInclude
      });
      if (!slot) throw httpError(409, "Изменить можно только предстоящее занятие");
      const items = slot.workout.workoutExercises.map((row) => {
        const sets = plannedSetsFor(row);
        if (row.id === match.rowId) {
          if (match.direction === "increase") sets.push(sets.at(-1));
          else sets.pop();
        }
        return { exerciseId: row.exerciseId, position: row.position, ...sessionSetPlan(sets) };
      });
      const copy = await db.workout.create({
        data: { userId, title: slot.workout.title, description: slot.workout.description, workoutExercises: { create: items } },
        select: { id: true }
      });
      await db.scheduledWorkout.update({ where: { id: slot.id }, data: { workoutId: copy.id } });
    }
    return db.trainingLoadDecision.create({
      data: { ...key, scheduleId: match.scheduleId, position: match.position, decision: input.decision }
    });
  });
}
