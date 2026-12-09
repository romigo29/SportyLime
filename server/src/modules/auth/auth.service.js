import bcrypt from "bcryptjs";
import { prisma } from "../../lib/prisma.js";
import { httpError } from "../../lib/http.js";
import { createAccessToken, createOnboardingToken } from "./auth.tokens.js";
import { validateTargetMuscles } from "../training/catalog.js";

async function matchesPassword(input, hash) {
  // Check the original first to preserve passwords saved with intentional whitespace.
  if (input.length <= 72 && await bcrypt.compare(input, hash)) return true;
  const cleaned = input.replace(/^[\s\u200B\u200E\u200F\u2060]+|[\s\u200B\u200E\u200F\u2060]+$/gu, "");
  return cleaned !== input && cleaned.length > 0 && cleaned.length <= 72 && bcrypt.compare(cleaned, hash);
}

export const publicUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  status: true
};

export const profileUserSelect = { ...publicUserSelect, sex: true, birthDate: true };

function serializeUser(user) {
  return { ...user, id: user.id.toString() };
}

export async function registerUser(input) {
  const existingUser = await prisma.user.findUnique({ where: { email: input.email } });
  if (existingUser) {
    throw httpError(409, "Пользователь с таким email уже зарегистрирован");
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      firstName: input.firstName,
      lastName: "",
      sex: input.sex,
      birthDate: input.birthDate,
      status: "onboarding"
    },
    select: publicUserSelect
  });

  return {
    onboardingToken: createOnboardingToken(user),
    user: serializeUser(user)
  };
}

export async function completeUserProfile(userId, { weightKg, ...input }) {
  const id = BigInt(userId);
  const user = await prisma.user.findFirst({
    where: { id, deletedAt: null },
    select: publicUserSelect
  });

  if (!user || user.status !== "onboarding") {
    throw httpError(409, "Настройка профиля уже завершена или недоступна");
  }

  const updatedUser = await prisma.$transaction(async (transaction) => {
    await validateTargetMuscles(transaction, input.targetMuscleGroupIds);
    const updated = await transaction.user.updateMany({
      where: { id, status: "onboarding", deletedAt: null },
      data: { status: "active" }
    });
    if (!updated.count) throw httpError(409, "Настройка профиля уже завершена или недоступна");
    await transaction.userProfile.upsert({
      where: { userId: id },
      update: input,
      create: { userId: id, ...input }
    });

    if (weightKg) {
      const metric = await transaction.metricType.findUniqueOrThrow({ where: { name: "Масса тела" } });
      await transaction.progressRecord.create({
        data: { userId: id, recordedAt: new Date(), values: { create: { metricTypeId: metric.id, value: weightKg } } }
      });
    }
    return { ...user, status: "active" };
  });

  return {
    token: createAccessToken(updatedUser),
    user: serializeUser(updatedUser)
  };
}

export async function loginUser(input) {
  const user = await prisma.user.findFirst({
    where: { email: input.email, deletedAt: null },
    select: { ...publicUserSelect, passwordHash: true }
  });

  const passwordMatches = user
    ? await matchesPassword(input.password, user.passwordHash)
    : false;

  if (!user || !passwordMatches) {
    if (user) {
      await prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: { increment: 1 } } });
    }
    throw httpError(401, "Неверный email или пароль");
  }

  if (!["client", "admin"].includes(user.role)) throw httpError(403, "Роль пользователя недоступна");
  if (user.status === "onboarding") {
    const { passwordHash, ...safeUser } = user;
    return {
      onboardingRequired: true,
      onboardingToken: createOnboardingToken(user),
      user: serializeUser(safeUser)
    };
  }

  if (user.status !== "active") {
    throw httpError(403, "Аккаунт недоступен");
  }

  const { passwordHash, ...safeUser } = user;
  return {
    onboardingRequired: false,
    token: createAccessToken(user),
    user: serializeUser(safeUser)
  };
}

export async function getCurrentUser(userId, select = publicUserSelect) {
  const user = await prisma.user.findFirst({
    where: { id: BigInt(userId), status: "active", deletedAt: null },
    select
  });

  if (!user) {
    throw httpError(404, "Пользователь не найден");
  }

  return serializeUser(user);
}
