import { prisma } from "../../lib/prisma.js";
import { httpError } from "../../lib/http.js";
import { copyWorkout } from "./workouts.js";

const levels = ["beginner", "intermediate", "advanced"];
const templates = [
  { key: "home-start", title: "Всё тело дома", description: "Базовая тренировка с собственным весом.", level: "beginner",
    location: "both", type: "functional", goals: ["fitness", "strength"], minutes: 20, weekly: 3,
    exercises: [["squat", 3, 10], ["push-up", 2, 6], ["bridge", 3, 10], ["plank", 2, null, null, 20]] },
  { key: "walking", title: "Кардио на каждый день", description: "Быстрая ходьба в комфортном темпе.", level: "beginner",
    location: "both", type: "cardio", goals: ["fitness", "endurance", "weight"], minutes: 15, weekly: 4,
    exercises: [["walk", 1, null, null, 900]] },
  { key: "core", title: "Ноги и кор", description: "Короткая программа без инвентаря.", level: "beginner",
    location: "both", type: "strength", goals: ["strength", "fitness"], minutes: 15, weekly: 2,
    exercises: [["bridge", 3, 12], ["squat", 2, 10], ["plank", 2, null, null, 25]] },
  { key: "gym-strength", title: "Силовая с гантелями", description: "Ноги, спина и кор в одной программе.", level: "intermediate",
    location: "gym", type: "strength", goals: ["strength", "muscle"], minutes: 35, weekly: 3,
    exercises: [["squat-dumbbell", 3, 10, 4], ["row", 3, 10, 4], ["plank", 3, null, null, 30]] },
  { key: "upper-body", title: "Верхняя часть тела", description: "Упражнения на спину, грудь и плечи.", level: "intermediate",
    location: "gym", type: "strength", goals: ["muscle", "strength"], minutes: 30, weekly: 3,
    exercises: [["row", 4, 10, 4], ["push-up", 3, 10], ["plank", 3, null, null, 30]] }
];

async function availableTemplates() {
  const catalog = await prisma.exercise.findMany({
    where: { status: "active", catalogKey: { not: null } },
    select: { id: true, name: true, catalogKey: true }
  });
  const byKey = new Map(catalog.map((item) => [item.catalogKey, item]));
  return templates.filter((item) => item.exercises.every(([key]) => byKey.has(key))).map((item) => ({
    ...item,
    exercises: item.exercises.map(([key, plannedSets, plannedReps = null, plannedWeight = null, plannedDurationSeconds = null]) => ({
      exerciseId: byKey.get(key).id, name: byKey.get(key).name,
      plannedSets, plannedReps, plannedWeight, plannedDurationSeconds, restSeconds: 45
    }))
  }));
}

export async function recommendations(userId) {
  const [profile, options] = await Promise.all([
    prisma.userProfile.findUnique({ where: { userId } }),
    availableTemplates()
  ]);
  const available = options.filter((item) => (
    levels.indexOf(item.level) <= levels.indexOf(profile?.experienceLevel ?? "beginner") &&
    (item.location === "both" || profile?.trainingLocation === "both" || item.location === profile?.trainingLocation) &&
    item.minutes <= (profile?.preferredDurationMinutes ?? 45)
  ));
  if (!available.length) return [];

  const usage = await prisma.workout.findMany({
    where: {
      templateKey: { in: available.map((item) => item.key) },
      user: { status: "active", deletedAt: null, ...(profile ? { profile: { experienceLevel: profile.experienceLevel } } : {}) },
      scheduledWorkouts: { some: { session: { status: { in: ["completed", "cancelled"] } } } }
    },
    select: {
      templateKey: true,
      scheduledWorkouts: { where: { session: { status: { in: ["completed", "cancelled"] } } },
        select: { session: { select: { status: true } } } }
    }
  });
  const stats = new Map(available.map(({ key }) => [key, { attempts: 0, completed: 0 }]));
  for (const plan of usage) {
    const counts = stats.get(plan.templateKey);
    for (const { session } of plan.scheduledWorkouts) {
      counts.attempts += 1;
      if (session.status === "completed") counts.completed += 1;
    }
  }
  const enough = [...stats.values()].some(({ attempts }) => attempts >= 5);
  const candidates = enough ? available : available.filter((item) => item.level === "beginner");
  return candidates.map((item) => {
    const { attempts, completed } = stats.get(item.key);
    const goalMatches = item.goals.includes(profile?.primaryGoal ?? "fitness");
    const typeMatches = profile?.trainingTypes.includes(item.type);
    const score = Number(goalMatches) * 3 + Number(Boolean(typeMatches)) * 2
      - Math.abs((profile?.preferredSessionsPerWeek ?? 3) - item.weekly) * 0.25
      + (attempts >= 5 ? completed / attempts * 2 : 0);
    const reasons = ["Подходит по месту, опыту и доступному времени"];
    if (goalMatches) reasons.push("Соответствует основной цели");
    if (typeMatches) reasons.push("Совпадает с выбранным типом тренировок");
    if (attempts >= 5) reasons.push(`В группе с сопоставимым опытом завершено ${completed} из ${attempts} начатых занятий`);
    if (!enough) reasons.push("Базовая программа, пока недостаточно статистики");
    return { ...item, reasons, score };
  }).sort((a, b) => b.score - a.score || a.minutes - b.minutes)
    .slice(0, 4)
    .map(({ score, ...item }) => item);
}

export async function adoptRecommendation(userId, key) {
  const item = (await recommendations(userId)).find((template) => template.key === key);
  if (!item) throw httpError(404, "Программа недоступна. Обновите подборку");
  return copyWorkout(userId, key, item.title, item.description, item.exercises.map(({ name, ...exercise }) => exercise));
}
