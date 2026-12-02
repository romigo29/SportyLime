ALTER TABLE "user_profiles"
ADD COLUMN "target_muscle_group_ids" BIGINT[] NOT NULL DEFAULT ARRAY[]::BIGINT[];
