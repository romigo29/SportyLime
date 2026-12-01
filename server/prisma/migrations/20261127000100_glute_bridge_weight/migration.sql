UPDATE "exercises"
SET "measurement_type" = 'reps_optional_weight', "updated_at" = CURRENT_TIMESTAMP
WHERE "catalog_key" = 'bridge' AND "measurement_type" = 'reps';
