INSERT INTO "exercise_media" ("exercise_id", "media_type", "url", "caption", "sort_order")
SELECT id, 'image', '/exercise-demos/exercisedb/' || catalog_key || '.gif', 'ExerciseDB · AscendAPI', -1
FROM "exercises"
WHERE catalog_key IN ('push-up', 'bridge', 'row', 'squat-dumbbell', 'squat-kettlebell', 'deadlift-barbell')
ON CONFLICT ("exercise_id", "sort_order") DO NOTHING;
