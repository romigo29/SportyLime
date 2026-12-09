import { prisma, runSerializableTransaction } from "../../lib/prisma.js";
import { httpError } from "../../lib/http.js";
import { copyWorkout } from "./workouts.js";
import { exerciseInclude } from "./catalog.js";

const levels = ["beginner", "intermediate", "advanced"];
export const templateInclude = {
  exercises: { orderBy: { position: "asc" }, include: { exercise: { include: exerciseInclude } } }
};

export async function recommendations(userId, db = prisma, { forWeek = false } = {}) {
  const [profile, options] = await Promise.all([
    db.userProfile.findUnique({ where: { userId } }),
    db.workoutTemplate.findMany({
      where: { exercises: { some: {}, every: { exercise: { status: "active" } } } },
      include: templateInclude,
      orderBy: { key: "asc" }
    })
  ]);
  const experience = profile?.experienceLevel ?? "beginner";
  const location = profile?.trainingLocation;
  const types = profile?.trainingTypes ?? [];
  const available = options.filter((item) => (
    levels.indexOf(item.level) <= levels.indexOf(experience) &&
    (item.location === "both" || location === "both" || item.location === location) &&
    (!types.length || types.includes(item.type)) &&
    item.minutes <= (profile?.preferredDurationMinutes ?? 45)
  ));
  if (!available.length) return [];

  const usage = await db.workout.findMany({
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
  const ranked = available.map(({ exercises, ...item }) => {
    const { attempts, completed } = stats.get(item.key);
    const goalMatches = item.goals.includes(profile?.primaryGoal ?? "fitness");
    const levelMatches = item.level === experience;
    const muscleGroupIds = [...new Set(exercises.flatMap(({ exercise }) => exercise.muscleGroups.map(({ muscleGroupId }) => muscleGroupId)))];
    const matchedMuscles = (profile?.targetMuscleGroupIds ?? []).filter((id) => muscleGroupIds.includes(id)).length;
    const score = (forWeek ? matchedMuscles * 4 : 0) + Number(goalMatches) * 3
      + (levelMatches ? 0.75 : 0)
      - Math.abs((profile?.preferredSessionsPerWeek ?? 3) - item.weekly) * 0.25
      + (attempts >= 5 ? completed / attempts * 2 : 0);
    const reasons = ["Подходит по месту, опыту и доступному времени"];
    if (goalMatches) reasons.push("Соответствует основной цели");
    if (levelMatches) reasons.push("Соответствует уровню подготовки");
    if (types.length) reasons.push("Совпадает с выбранным типом тренировок");
    if (attempts >= 5) reasons.push(`В группе с сопоставимым опытом завершено ${completed} из ${attempts} начатых занятий`);
    return { ...item, exercises: exercises.map(({ exerciseId, exercise, sets }) => ({
      exerciseId, name: exercise.name, media: exercise.media, sets
    })), reasons, score };
  }).sort((a, b) => {
    const venuePriority = location === "both" ? 0 : Number(b.location === location) - Number(a.location === location);
    return venuePriority || b.score - a.score || a.minutes - b.minutes;
  });
  return (forWeek ? ranked : ranked.slice(0, 4)).map(({ score, ...item }) => item);
}

export async function adoptRecommendation(userId, key) {
  return runSerializableTransaction(async (db) => {
    const item = (await recommendations(userId, db)).find((template) => template.key === key);
    if (!item) throw httpError(404, "Программа недоступна. Обновите подборку");
    return copyWorkout(db, userId, key, item.title, item.description, item.exercises.map(({ exerciseId, sets }) => ({ exerciseId, sets })));
  });
}
