import { prisma } from "../../lib/prisma.js";
import { httpError } from "../../lib/http.js";
import { bodyWeightSchema } from "../auth/auth.schemas.js";
import { ownedSchedule, scheduleInclude } from "./schedule.js";
import { listCompleted, sessionMuscleLoad } from "./sessions.js";

const dayMs = 86400000;
const isoDay = (date) => date.toISOString().slice(0, 10);
const goalInclude = { metricType: true, exercise: { select: { id: true, name: true, measurementType: true } } };

export function dates(timeZone) {
  let formatter;
  try {
    formatter = new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  } catch {
    throw httpError(400, "Некорректный часовой пояс");
  }
  const day = (value) => formatter.format(value);
  const today = new Date(day(new Date()));
  const monday = new Date(today.getTime() - ((today.getUTCDay() + 6) % 7) * dayMs);
  const week = Array.from({ length: 7 }, (_, index) => isoDay(new Date(monday.getTime() + index * dayMs)));
  return { day, today, week };
}

const recordFields = {
  reps: { field: "reps", unit: "повт." },
  reps_optional_weight: { field: "reps", unit: "повт." },
  weight_reps: { field: "weight", unit: "кг" },
  duration: { field: "durationSeconds", unit: "с" },
  distance_duration: { field: "distanceMeters", unit: "м" }
};

function sessionSummary(session) {
  const volume = session.sessionExercises.reduce((total, exercise) => (
    total + exercise.setResults.reduce((sum, set) => sum + Number(set.weight ?? 0) * (set.reps ?? 0), 0)
  ), 0);
  return {
    id: session.id,
    title: session.workoutTitle ?? session.scheduledWorkout.workout.title,
    endedAt: session.endedAt,
    durationSeconds: Math.max(0, Math.round((session.endedAt - session.startedAt) / 1000)),
    volume: Math.round(volume * 100) / 100,
    feeling: session.feeling,
    exercises: session.sessionExercises.filter((item) => item.setResults.length).length
  };
}

export async function history(userId, period) {
  return (await listCompleted(userId, period)).map((session) => ({
    ...sessionSummary(session),
    sets: session.sessionExercises.reduce((total, item) => total + item.setResults.length, 0),
    muscleLoad: sessionMuscleLoad(session)
  }));
}

export async function saveMeasurement(userId, { recordedAt, values }, id) {
  if (recordedAt > new Date()) throw httpError(400, "Дата замера должна быть не позже текущего времени");
  if (new Set(values.map((item) => item.metricTypeId)).size !== values.length) {
    throw httpError(400, "Каждый показатель можно указать один раз");
  }
  const types = await prisma.metricType.findMany({ where: { id: { in: values.map((item) => item.metricTypeId) } } });
  if (types.length !== values.length) throw httpError(400, "Выбран неизвестный показатель");
  if (values.some((item) => types.some(({ id, unit }) => id === item.metricTypeId && unit === "%" && item.value > 100))) {
    throw httpError(400, "Процент должен быть в пределах от 0 до 100");
  }
  if (values.some((item) => types.some(({ id, name }) => id === item.metricTypeId && name === "Масса тела" &&
      !bodyWeightSchema.safeParse(item.value).success))) {
    throw httpError(400, "Укажите массу тела от 20 до 700 кг");
  }
  if (id) return prisma.progressRecord.update({
    where: { id, userId }, data: { recordedAt, values: { deleteMany: {}, create: values } }
  });
  return prisma.progressRecord.create({ data: { userId, recordedAt, values: { create: values } } });
}

export function deleteMeasurement(userId, id) {
  return prisma.progressRecord.delete({ where: { id, userId } });
}

export async function saveGoal(userId, input, id) {
  const { goalType, metricTypeId, exerciseId, startValue, ...fields } = input;
  const data = { ...fields, goalType, metricTypeId: null, exerciseId: null, startValue: null };
  if (goalType === "metric") {
    const metric = await prisma.metricType.findUnique({ where: { id: metricTypeId } });
    if (!metric) throw httpError(400, "Выбран неизвестный показатель");
    if (metric.unit === "%" && Math.max(startValue, fields.targetValue) > 100) throw httpError(400, "Процент должен быть в пределах от 0 до 100");
    data.metricTypeId = metricTypeId;
    data.startValue = startValue;
  }
  if (goalType === "exercise") {
    if (!await prisma.exercise.findUnique({ where: { id: exerciseId } })) throw httpError(400, "Упражнение не найдено");
    data.exerciseId = exerciseId;
  }
  if (!id) return prisma.userGoal.create({ data: { userId, ...data }, include: goalInclude });
  return prisma.userGoal.update({ where: { id, userId, status: { not: "archived" } }, data, include: goalInclude });
}

export function archiveGoal(userId, id) {
  return prisma.userGoal.update({ where: { id, userId }, data: { status: "archived" } });
}

export function listMeasurements(userId, period = {}) {
  return prisma.progressRecord.findMany({
    where: { userId, recordedAt: { gte: period.from, lt: period.to } },
    include: { values: { include: { metricType: true } } },
    orderBy: [{ recordedAt: "desc" }, { id: "desc" }]
  });
}

async function goalProgress(userId, calendar, includeVisuals = false) {
  const goals = await prisma.userGoal.findMany({
    where: { userId, status: { not: "archived" } }, include: goalInclude, orderBy: { createdAt: "desc" }
  });
  if (!goals.length) return [];
  const [sessions, records] = await Promise.all([
    goals.some((goal) => goal.goalType !== "metric") ? listCompleted(userId) : [],
    goals.some((goal) => goal.goalType === "metric") ? listMeasurements(userId) : []
  ]);
  return goals.map((goal) => {
    const start = isoDay(goal.startDate);
    const target = goal.targetDate && isoDay(goal.targetDate);
    const inside = (date) => {
      const day = calendar.day(date);
      return day >= start && (!target || day <= target);
    };
    const wanted = Number(goal.targetValue);
    const baseline = Number(goal.startValue ?? 0);
    let actual = 0;
    let unit = "трен.";
    let points = [];
    let week;
    if (goal.goalType === "weekly") {
      const lastDay = goal.targetDate && goal.targetDate < calendar.today ? goal.targetDate : calendar.today;
      const monday = lastDay.getTime() - ((lastDay.getUTCDay() + 6) % 7) * dayMs;
      const buckets = new Map(Array.from({ length: 7 }, (_, index) => {
        const date = isoDay(new Date(monday + index * dayMs));
        return [date, { date, count: 0, inPeriod: date >= start && (!target || date <= target), future: date > isoDay(calendar.today) }];
      }));
      for (const { endedAt } of sessions) {
        const bucket = buckets.get(calendar.day(endedAt));
        if (bucket?.inPeriod && !bucket.future) {
          bucket.count++;
          actual++;
        }
      }
      week = [...buckets.values()];
    } else if (goal.goalType === "metric") {
      unit = goal.metricType?.unit ?? "";
      points = records.filter(({ recordedAt }) => inside(recordedAt)).flatMap(({ recordedAt, values }) =>
        values.filter(({ metricTypeId }) => metricTypeId === goal.metricTypeId)
          .map(({ value }) => ({ at: recordedAt, date: calendar.day(recordedAt), value: Number(value) })));
      actual = points[0]?.value ?? baseline;
    } else if (goal.exercise) {
      const metric = recordFields[goal.exercise.measurementType];
      if (metric) {
        unit = metric.unit;
        for (const session of sessions.filter((item) => inside(item.endedAt))) {
          let sessionBest = null;
          for (const exercise of session.sessionExercises.filter((item) => item.exerciseId === goal.exerciseId)) {
            for (const set of exercise.setResults) {
              const value = set[metric.field];
              if (value != null) sessionBest = Math.max(sessionBest ?? 0, Number(value));
            }
          }
          if (sessionBest !== null) {
            actual = Math.max(actual, sessionBest);
            if (includeVisuals) points.push({ at: session.endedAt, date: calendar.day(session.endedAt), value: sessionBest });
          }
        }
      }
    }
    const ratio = wanted === baseline ? Number(actual === wanted) : (actual - baseline) / (wanted - baseline);
    const percent = Math.min(100, Math.max(0, Math.floor(ratio * 100)));
    const state = start > isoDay(calendar.today) ? "upcoming" :
      percent === 100 ? "achieved" : target && target < isoDay(calendar.today) ? "expired" : "active";
    const visual = week ? { week } : { points: points.slice(0, 30).reverse(), totalPoints: points.length };
    return { ...goal, actual, unit, percent, state, ...(includeVisuals && { visual }) };
  });
}

export function getGoals(userId, { timeZone }) {
  return goalProgress(userId, dates(timeZone), true);
}

function personalRecords(sessions, from) {
  const best = new Map();
  // Oldest first so a repeated result retains the date when it was first set.
  for (const session of [...sessions].reverse()) {
    for (const item of session.sessionExercises) {
      const metric = recordFields[item.exercise.measurementType];
      if (!metric) continue;
      for (const set of item.setResults) {
        const value = Number(set[metric.field] ?? 0);
        if (value > (best.get(item.exerciseId)?.value ?? 0)) {
          best.set(item.exerciseId, { id: item.exerciseId, name: item.exercise.name, value, unit: metric.unit, date: session.endedAt });
        }
      }
    }
  }
  return [...best.values()].filter((item) => !from || item.date >= from).sort((a, b) => b.date - a.date);
}

export async function getProgress(userId, period) {
  const calendar = dates(period.timeZone);
  const [allSessions, records, goals] = await Promise.all([
    listCompleted(userId, { to: period.to }),
    listMeasurements(userId, period),
    goalProgress(userId, calendar, true)
  ]);
  const sessions = allSessions.filter((item) => !period.from || item.endedAt >= period.from).map(sessionSummary);
  const rows = new Map();
  for (const item of sessions) {
    const date = calendar.day(item.endedAt);
    const day = rows.get(date) ?? { date, count: 0, durationMinutes: 0, volume: 0 };
    day.count += 1;
    day.durationMinutes += item.durationSeconds / 60;
    day.volume += item.volume;
    rows.set(date, day);
  }
  return {
    summary: {
      count: sessions.length,
      durationMinutes: Math.round(sessions.reduce((sum, item) => sum + item.durationSeconds, 0) / 60),
      volume: Math.round(sessions.reduce((sum, item) => sum + item.volume, 0) * 100) / 100
    },
    days: [...rows.values()].reverse(),
    personalRecords: personalRecords(allSessions, period.from),
    measurements: records,
    goals
  };
}

export async function getDashboard(userId, { timeZone }) {
  const calendar = dates(timeZone);
  const scheduleWhere = { ...ownedSchedule(userId), cancelledAt: null };
  const [sessions, profile, goals, current, scheduled] = await Promise.all([
    prisma.workoutSession.findMany({
      where: { scheduledWorkout: ownedSchedule(userId), status: "completed", endedAt: { not: null } },
      select: { endedAt: true }
    }),
    prisma.userProfile.findUnique({ where: { userId } }),
    goalProgress(userId, calendar),
    prisma.scheduledWorkout.findFirst({
      where: { ...scheduleWhere, session: { status: "in_progress" } }, include: scheduleInclude, orderBy: { scheduledAt: "asc" }
    }),
    prisma.scheduledWorkout.findFirst({
      where: { ...scheduleWhere, scheduledAt: { gte: new Date() }, session: null },
      include: scheduleInclude, orderBy: { scheduledAt: "asc" }
    })
  ]);
  const counts = new Map();
  for (const item of sessions) {
    const day = calendar.day(item.endedAt);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  let streak = 0;
  let cursor = calendar.today.getTime();
  if (!counts.has(isoDay(calendar.today))) cursor -= dayMs;
  while (counts.has(isoDay(new Date(cursor)))) {
    streak += 1;
    cursor -= dayMs;
  }
  return {
    next: current ?? scheduled, streak, weeklyTarget: profile?.preferredSessionsPerWeek ?? 3,
    days: calendar.week.map((day) => counts.get(day) ?? 0),
    weekDates: calendar.week,
    today: isoDay(calendar.today),
    activeGoal: goals.find((goal) => ["active", "achieved"].includes(goal.state)) ?? null
  };
}
