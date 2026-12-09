import { prisma } from "../../lib/prisma.js";
import { getCurrentUser, profileUserSelect } from "../auth/auth.service.js";
import { validateTargetMuscles } from "./catalog.js";
import { bodyMeasurementNames } from "./training.schemas.js";

const profileMeasurementNames = { weightKg: "Масса тела", ...bodyMeasurementNames };

async function latestProfileMeasurements(db, userId) {
  const types = await db.metricType.findMany({
    where: { name: { in: Object.values(profileMeasurementNames) } },
    select: {
      id: true,
      name: true,
      progressValues: {
        where: { progressRecord: { userId } },
        orderBy: [{ progressRecord: { recordedAt: "desc" } }, { progressRecordId: "desc" }],
        take: 1,
        select: { value: true }
      }
    }
  });
  return new Map(types.map(({ name, id, progressValues }) => [
    name, { id, value: progressValues.length ? Number(progressValues[0].value) : null }
  ]));
}

function profileMeasurementsResponse(measurements) {
  return {
    weightKg: measurements.get(profileMeasurementNames.weightKg)?.value ?? null,
    bodyMeasurements: Object.fromEntries(Object.entries(bodyMeasurementNames).map(([key, name]) => [
      key, measurements.get(name)?.value ?? null
    ]))
  };
}

export async function getProfile(userId) {
  const [user, profile, measurements] = await Promise.all([
    getCurrentUser(userId, profileUserSelect),
    prisma.userProfile.findUnique({ where: { userId } }),
    latestProfileMeasurements(prisma, userId)
  ]);
  return { user, profile, ...profileMeasurementsResponse(measurements) };
}

export async function saveProfile(userId, {
  firstName, lastName, email, sex, birthDate, weightKg, bodyMeasurements, ...settings
}) {
  return prisma.$transaction(async (db) => {
    await validateTargetMuscles(db, settings.targetMuscleGroupIds);
    const user = await db.user.update({
      where: { id: userId, status: "active", deletedAt: null },
      data: { firstName, lastName, email, sex, birthDate },
      select: profileUserSelect
    });
    const profile = await db.userProfile.upsert({
      where: { userId }, create: { userId, ...settings }, update: settings
    });
    const measurements = await latestProfileMeasurements(db, userId);
    const changed = [];
    for (const [key, value] of Object.entries({ weightKg, ...bodyMeasurements })) {
      if (value == null) continue;
      const name = profileMeasurementNames[key];
      const metric = measurements.get(name) ?? await db.metricType.findUniqueOrThrow({ where: { name } });
      if (value === metric.value) continue;
      changed.push({ metricTypeId: metric.id, value });
      measurements.set(name, { id: metric.id, value });
    }
    if (changed.length) {
      await db.progressRecord.create({ data: { userId, recordedAt: new Date(), values: { create: changed } } });
    }
    return { user, profile, ...profileMeasurementsResponse(measurements) };
  });
}
