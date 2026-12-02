INSERT INTO "exercise_media" ("exercise_id", "media_type", "url", "caption", "sort_order")
SELECT id, 'image', '/exercise-demos/exercisedb/' || catalog_key || '.gif', 'ExerciseDB · AscendAPI', -1
FROM "exercises"
WHERE catalog_key IN (
    'dumbbell-flat-bench-press',
    'smith-squat',
    'cable-crossover-fly',
    'lat-pulldown-seated',
    'stationary-bike-cardio',
    'pec-deck-fly',
    'assisted-pull-up',
    'machine-leg-press',
    'machine-leg-curl',
    'machine-hip-abduction',
    'machine-leg-extension',
    'machine-hack-squat',
    'seated-low-cable-row',
    'hammer-chest-press-seated',
    'hammer-row-seated'
)
ON CONFLICT ("exercise_id", "sort_order") DO NOTHING;
