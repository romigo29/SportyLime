CREATE TABLE "training_load_decisions" (
  "user_id" BIGINT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "week_start" DATE NOT NULL,
  "muscle_group_id" BIGINT NOT NULL REFERENCES "muscle_groups"("id") ON DELETE CASCADE,
  "schedule_id" BIGINT NOT NULL,
  "position" SMALLINT NOT NULL,
  "decision" VARCHAR(8) NOT NULL CHECK ("decision" IN ('accepted', 'rejected')),
  PRIMARY KEY ("user_id", "week_start", "muscle_group_id")
);
CREATE INDEX "training_load_decisions_muscle_group_id_idx" ON "training_load_decisions" ("muscle_group_id");
