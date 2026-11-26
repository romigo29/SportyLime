ALTER TABLE "workout_exercises"
    ADD COLUMN "planned_reps_by_set" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];

ALTER TABLE "session_exercises"
    ADD COLUMN "planned_reps_by_set" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];
