import { prisma } from "../../lib/prisma.js";
import { httpError } from "../../lib/http.js";

export const exerciseInclude = {
  media: { orderBy: { sortOrder: "asc" } },
  muscleGroups: { include: { muscleGroup: true } }
};

export async function validateTargetMuscles(db, ids) {
  if (!ids?.length) return;
  const count = await db.muscleGroup.count({ where: { id: { in: ids } } });
  if (count !== ids.length) throw httpError(400, "Выберите группы мышц из каталога");
}

export function getCatalogEquipment() {
  return prisma.equipment.findMany({
    where: { exercises: { some: { exercise: { status: "active" } } } },
    orderBy: { name: "asc" }
  });
}

export async function getCatalog() {
  const [exercises, muscleGroups, metricTypes, equipment] = await Promise.all([
    prisma.exercise.findMany({
      where: { status: "active" },
      orderBy: { name: "asc" },
      include: { ...exerciseInclude, equipment: { select: { equipmentKey: true } } }
    }),
    prisma.muscleGroup.findMany({ orderBy: { name: "asc" } }),
    prisma.metricType.findMany({ orderBy: { id: "asc" } }),
    getCatalogEquipment()
  ]);
  return {
    exercises: exercises.map(({ equipment: links, ...exercise }) => ({
      ...exercise,
      equipmentKeys: links.map(({ equipmentKey }) => equipmentKey)
    })),
    muscleGroups,
    metricTypes,
    equipment: equipment.map(({ key, name }) => ({ key, name }))
  };
}
