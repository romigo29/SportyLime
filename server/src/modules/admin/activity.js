import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ageBands } from "./demographics.js";

export const activityFilters = z.object({
  period: z.enum(["7", "28"]).default("28").transform(Number),
  sex: z.enum(["all", "female", "male", "unknown"]).default("all"),
  age: z.enum(["all", ...Object.keys(ageBands), "unknown"]).default("all"),
  timeZone: z.string().max(80).refine((value) => {
    try {
      new Intl.DateTimeFormat("ru", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Укажите корректный часовой пояс").default("UTC")
});

export async function getActivity({ period, sex, age, timeZone }) {
  const step = period === 7 ? 1 : 7;
  const [minAge, maxAge] = ageBands[age] ?? [null, null];
  const [report] = await prisma.$queryRaw`
    WITH bounds AS (
      SELECT (CURRENT_TIMESTAMP AT TIME ZONE ${timeZone})::date - (${period}::int - 1) AS first_day,
             (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date AS age_date
    ),
    sessions AS (
      SELECT s.id, w.template_key,
             ((s.ended_at AT TIME ZONE ${timeZone})::date - b.first_day) / ${step}::int AS bucket
      FROM workout_sessions s
      JOIN scheduled_workouts sw ON sw.id = s.scheduled_workout_id
      JOIN workouts w ON w.id = sw.workout_id
      JOIN users u ON u.id = w.user_id
      CROSS JOIN bounds b
      CROSS JOIN LATERAL (
        SELECT CASE WHEN u.birth_date <= b.age_date
                    THEN EXTRACT(YEAR FROM AGE(b.age_date, u.birth_date))::int END AS years
      ) a
      WHERE s.status = 'completed'
        AND s.ended_at >= (b.first_day::timestamp AT TIME ZONE ${timeZone})
        AND s.ended_at <= CURRENT_TIMESTAMP
        AND u.role = 'client' AND u.deleted_at IS NULL
        AND (${sex} = 'all' OR COALESCE(u.sex, 'unknown') = ${sex})
        AND (${age} = 'all' OR (${age} = 'unknown' AND a.years IS NULL)
          OR (a.years >= ${minAge}::int AND (${maxAge}::int IS NULL OR a.years < ${maxAge}::int)))
    ),
    performed AS (
      SELECT DISTINCT s.id AS session_id, se.exercise_id
      FROM sessions s
      JOIN session_exercises se ON se.session_id = s.id AND se.status = 'completed'
    ),
    activity AS (
      SELECT bucket, COUNT(*) AS value FROM sessions GROUP BY bucket
    ),
    trend AS (
      SELECT to_char(b.first_day + n.bucket * ${step}::int, 'YYYY-MM-DD') AS date,
             COALESCE(a.value, 0) AS value
      FROM bounds b
      CROSS JOIN generate_series(0, ${period / step - 1}::int) AS n(bucket)
      LEFT JOIN activity a ON a.bucket = n.bucket
    ),
    exercises AS (
      SELECT e.id::text AS id, e.name, COUNT(*) AS value
      FROM performed p JOIN exercises e ON e.id = p.exercise_id
      GROUP BY e.id ORDER BY value DESC, e.name, e.id LIMIT 5
    ),
    equipment AS (
      SELECT e.key AS id, e.name, COUNT(DISTINCT p.session_id) AS value
      FROM performed p
      JOIN exercise_equipment ee ON ee.exercise_id = p.exercise_id
      JOIN equipment e ON e.key = ee.equipment_key
      WHERE e.key NOT IN ('barbell', 'dumbbell', 'kettlebell', 'bench-press-bench')
      GROUP BY e.key ORDER BY value DESC, e.name, e.key LIMIT 5
    ),
    programs AS (
      SELECT t.key AS id, t.title AS name, COUNT(*) AS value
      FROM sessions s JOIN workout_templates t ON t.key = s.template_key
      GROUP BY t.key ORDER BY value DESC, t.title, t.key LIMIT 5
    )
    SELECT (SELECT json_agg(trend ORDER BY date) FROM trend) AS trend,
           COALESCE((SELECT json_agg(exercises ORDER BY value DESC, name, id) FROM exercises), '[]') AS exercises,
           COALESCE((SELECT json_agg(equipment ORDER BY value DESC, name, id) FROM equipment), '[]') AS equipment,
           COALESCE((SELECT json_agg(programs ORDER BY value DESC, name, id) FROM programs), '[]') AS programs
  `;
  return report;
}
