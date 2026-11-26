import { prisma } from "../src/lib/prisma.js";

const email = process.argv[2]?.trim().toLowerCase();
try {
  if (!email) throw new Error("Укажите email зарегистрированного пользователя");
  const { count } = await prisma.user.updateMany({
    where: { email, status: "active", deletedAt: null }, data: { role: "admin" }
  });
  if (!count) throw new Error("Активный пользователь с таким email не найден");
  console.log("Роль администратора назначена");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
