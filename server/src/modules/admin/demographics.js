import { prisma } from "../../lib/prisma.js";

export const ageBands = {
  under18: [0, 18],
  "18to24": [18, 25],
  "25to34": [25, 35],
  "35to44": [35, 45],
  "45to54": [45, 55],
  "55plus": [55, null]
};

function ageGroup(birthDate, today) {
  if (!birthDate || birthDate > today) return "unknown";
  const birthdayThisYear = today.toISOString().slice(5, 10) >= birthDate.toISOString().slice(5, 10);
  const age = today.getUTCFullYear() - birthDate.getUTCFullYear() - Number(!birthdayThisYear);
  return Object.entries(ageBands).find(([, [min, max]]) => age >= min && (max === null || age < max))[0];
}

export async function getDemographics() {
  const rows = await prisma.$queryRaw`
    SELECT u.sex, u.birth_date AS "birthDate",
           COUNT(DISTINCT u.id) AS users, COUNT(s.id) AS completed
    FROM users u
    LEFT JOIN workouts w ON w.user_id = u.id
    LEFT JOIN scheduled_workouts sw ON sw.workout_id = w.id
    LEFT JOIN workout_sessions s ON s.scheduled_workout_id = sw.id AND s.status = 'completed'
    WHERE u.role = 'client' AND u.deleted_at IS NULL
    GROUP BY u.sex, u.birth_date
  `;
  const today = new Date();
  const bySex = {};
  const byAge = {};
  for (const row of rows) {
    const sex = row.sex ?? "unknown";
    const age = ageGroup(row.birthDate, today);
    for (const group of [bySex[sex] ??= { users: 0, completed: 0 }, byAge[age] ??= { users: 0, completed: 0 }]) {
      group.users += Number(row.users);
      group.completed += Number(row.completed);
    }
  }
  return { bySex, byAge };
}
