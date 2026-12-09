INSERT INTO "exercise_media" ("exercise_id", "media_type", "url", "caption", "sort_order")
SELECT exercise.id, 'image', '/exercise-demos/rowing-machine-cardio.webp', 'RepDB', -1
FROM "exercises" AS exercise
WHERE exercise."catalog_key" = 'rowing-machine-cardio'
  AND NOT EXISTS (
    SELECT 1 FROM "exercise_media" AS media
    WHERE media."exercise_id" = exercise.id AND media."media_type" = 'image'
  )
ON CONFLICT ("exercise_id", "sort_order") DO NOTHING;
