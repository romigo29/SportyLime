BEGIN;

CREATE TABLE "workout_templates" (
    "key" VARCHAR(40) PRIMARY KEY,
    "title" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "level" VARCHAR(20) NOT NULL,
    "location" VARCHAR(20) NOT NULL,
    "type" VARCHAR(20) NOT NULL,
    "goals" TEXT[],
    "minutes" SMALLINT NOT NULL,
    "weekly" SMALLINT NOT NULL
);

CREATE TABLE "workout_template_exercises" (
    "template_key" VARCHAR(40) NOT NULL REFERENCES "workout_templates"("key") ON DELETE CASCADE ON UPDATE CASCADE,
    "position" SMALLINT NOT NULL,
    "exercise_id" BIGINT NOT NULL REFERENCES "exercises"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "sets" JSONB NOT NULL,
    PRIMARY KEY ("template_key", "position")
);

INSERT INTO "workout_templates" ("key", "title", "description", "level", "location", "type", "goals", "minutes", "weekly") VALUES
('home-start', 'Всё тело дома', 'Базовая тренировка с собственным весом.', 'beginner', 'both', 'functional', ARRAY['fitness', 'strength'], 20, 3),
('walking', 'Кардио на каждый день', 'Быстрая ходьба в комфортном темпе.', 'beginner', 'both', 'cardio', ARRAY['fitness', 'endurance', 'weight'], 15, 4),
('core', 'Ноги и кор', 'Короткая программа без инвентаря.', 'beginner', 'both', 'strength', ARRAY['strength', 'fitness'], 15, 2),
('gym-strength', 'Силовая с гантелями', 'Ноги, спина и кор в одной программе.', 'intermediate', 'gym', 'strength', ARRAY['strength', 'muscle'], 35, 3),
('upper-body', 'Верхняя часть тела', 'Упражнения на спину, грудь и плечи.', 'intermediate', 'gym', 'strength', ARRAY['muscle', 'strength'], 30, 3);

INSERT INTO "workout_template_exercises" ("template_key", "position", "exercise_id", "sets")
SELECT plan.template_key, plan.position, exercise.id, (
    SELECT jsonb_agg(jsonb_build_object(
        'reps', plan.reps, 'weight', plan.weight, 'durationSeconds', plan.seconds,
        'distanceMeters', NULL, 'restSeconds', 45
    ) ORDER BY set_number)
    FROM generate_series(1, plan.set_count) AS generated(set_number)
)
FROM (VALUES
    ('home-start', 1, 'squat', 3, 10, NULL, NULL),
    ('home-start', 2, 'push-up', 2, 6, NULL, NULL),
    ('home-start', 3, 'bridge', 3, 10, NULL, NULL),
    ('home-start', 4, 'plank', 2, NULL, NULL, 20),
    ('walking', 1, 'walk', 1, NULL, NULL, 900),
    ('core', 1, 'bridge', 3, 12, NULL, NULL),
    ('core', 2, 'squat', 2, 10, NULL, NULL),
    ('core', 3, 'plank', 2, NULL, NULL, 25),
    ('gym-strength', 1, 'squat-dumbbell', 3, 10, 4, NULL),
    ('gym-strength', 2, 'row', 3, 10, 4, NULL),
    ('gym-strength', 3, 'plank', 3, NULL, NULL, 30),
    ('upper-body', 1, 'row', 4, 10, 4, NULL),
    ('upper-body', 2, 'push-up', 3, 10, NULL, NULL),
    ('upper-body', 3, 'plank', 3, NULL, NULL, 30)
) AS plan(template_key, position, catalog_key, set_count, reps, weight, seconds)
JOIN "exercises" AS exercise ON exercise.catalog_key = plan.catalog_key;

CREATE INDEX "workout_template_exercises_exercise_id_idx" ON "workout_template_exercises"("exercise_id");
CREATE INDEX "workouts_template_key_idx" ON "workouts"("template_key");
ALTER TABLE "workouts" ADD CONSTRAINT "workouts_template_key_fkey"
    FOREIGN KEY ("template_key") REFERENCES "workout_templates"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
