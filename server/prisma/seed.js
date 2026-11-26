import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const muscleGroups = [
  "Грудные мышцы",
  "Мышцы спины",
  "Плечи",
  "Бицепс",
  "Трицепс",
  "Мышцы ног",
  "Ягодичные мышцы",
  "Мышцы кора"
];

const metricTypes = [
  { name: "Масса тела", unit: "кг" },
  { name: "Обхват груди", unit: "см" },
  { name: "Обхват талии", unit: "см" },
  { name: "Обхват бедер", unit: "см" },
  { name: "Процент жира", unit: "%" }
];

async function main() {
  for (const name of muscleGroups) {
    await prisma.muscleGroup.upsert({
      where: { name },
      update: {},
      create: { name }
    });
  }

  for (const metricType of metricTypes) {
    await prisma.metricType.upsert({
      where: { name: metricType.name },
      update: { unit: metricType.unit },
      create: metricType
    });
  }
}

main()
  .then(async () => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });

