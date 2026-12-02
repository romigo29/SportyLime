import { prisma } from "../../lib/prisma.js";
import { getCurrentUser, publicUserSelect } from "../auth/auth.service.js";
import { validateTargetMuscles } from "./catalog.js";

export async function getProfile(userId) {
  const [user, profile] = await Promise.all([
    getCurrentUser(userId),
    prisma.userProfile.findUnique({ where: { userId } })
  ]);
  return { user, profile };
}

export async function saveProfile(userId, { firstName, lastName, email, ...settings }) {
  return prisma.$transaction(async (db) => {
    await validateTargetMuscles(db, settings.targetMuscleGroupIds);
    const user = await db.user.update({
      where: { id: userId, status: "active", deletedAt: null },
      data: { firstName, lastName, email },
      select: publicUserSelect
    });
    const profile = await db.userProfile.upsert({
      where: { userId }, create: { userId, ...settings }, update: settings
    });
    return { user, profile };
  });
}
