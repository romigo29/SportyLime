UPDATE "exercise_media" AS media
SET "url" = '/exercise-demos/rowing-machine-cardio.gif', "caption" = NULL
FROM "exercises" AS exercise
WHERE media."exercise_id" = exercise.id
  AND exercise."catalog_key" = 'rowing-machine-cardio'
  AND media."media_type" = 'image'
  AND media."url" = '/exercise-demos/rowing-machine-cardio.webp';
