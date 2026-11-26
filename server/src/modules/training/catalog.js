import { prisma } from "../../lib/prisma.js";

export const exerciseInclude = {
  media: { orderBy: { sortOrder: "asc" } },
  muscleGroups: { include: { muscleGroup: true } }
};

export async function getCatalog() {
  const [exercises, muscleGroups, metricTypes] = await Promise.all([
    prisma.exercise.findMany({ where: { status: "active" }, orderBy: { name: "asc" }, include: exerciseInclude }),
    prisma.muscleGroup.findMany({ orderBy: { name: "asc" } }),
    prisma.metricType.findMany({ orderBy: { id: "asc" } })
  ]);
  return { exercises, muscleGroups, metricTypes };
}
