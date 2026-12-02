BEGIN;

INSERT INTO "exercises" ("catalog_key", "name", "description", "instructions", "difficulty", "measurement_type", "updated_at") VALUES
('squat-overhead', 'Приседания с подъёмом рук', 'Приседания без инвентаря для ног и ягодиц.', 'Опуститесь в присед, сохраняя опору на всю стопу. При выпрямлении поднимите руки над головой. Опустите руки перед следующим повторением.', 'beginner', 'reps', CURRENT_TIMESTAMP),
('plank-transition', 'Планка с переходом на предплечья', 'Динамическое упражнение для мышц корпуса.', 'Начните в планке на ладонях. Опуститесь на предплечья поочерёдно, затем вернитесь на ладони. Сохраняйте устойчивое положение таза и чередуйте ведущую руку.', 'intermediate', 'duration', CURRENT_TIMESTAMP),
('high-knee-wall', 'Подъём коленей у стены', 'Кардиоупражнение на месте с опорой ладонями о стену.', 'Встаньте лицом к стене и обопритесь на неё ладонями. Поочерёдно поднимайте колени, сохраняя устойчивое положение корпуса и комфортный темп.', 'beginner', 'duration', CURRENT_TIMESTAMP),
('walk-treadmill-incline', 'Ходьба на дорожке с наклоном', 'Кардиоупражнение на беговой дорожке.', 'Начните ходьбу в комфортном темпе и установите умеренный наклон. Сохраняйте естественный шаг. В конце постепенно уменьшите скорость и наклон.', 'beginner', 'distance_duration', CURRENT_TIMESTAMP);

INSERT INTO "exercise_media" ("exercise_id", "media_type", "url", "caption")
SELECT id, 'image', '/exercise-demos/exercisedb/' || catalog_key || '.gif', 'ExerciseDB · AscendAPI'
FROM "exercises"
WHERE catalog_key IN ('squat-overhead', 'plank-transition', 'high-knee-wall', 'walk-treadmill-incline');

INSERT INTO "exercise_muscle_groups" ("exercise_id", "muscle_group_id")
SELECT replacement.id, links.muscle_group_id
FROM (VALUES ('squat', 'squat-overhead'), ('plank', 'plank-transition'),
    ('walk', 'high-knee-wall'), ('walk', 'walk-treadmill-incline')) AS mapping(old_key, new_key)
JOIN "exercises" original ON original.catalog_key = mapping.old_key
JOIN "exercises" replacement ON replacement.catalog_key = mapping.new_key
JOIN "exercise_muscle_groups" links ON links.exercise_id = original.id;

INSERT INTO "equipment" ("key", "name", "recognition_description")
VALUES ('treadmill', 'Беговая дорожка', 'Тренажёр с длинным движущимся полотном для ходьбы и бега, обычно с поручнями и панелью управления.')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "exercise_equipment" ("exercise_id", "equipment_key")
SELECT id, 'treadmill' FROM "exercises" WHERE catalog_key = 'walk-treadmill-incline';

UPDATE "workout_template_exercises" entry
SET exercise_id = replacement.id,
    sets = CASE WHEN replacement.catalog_key = 'high-knee-wall' THEN (
      SELECT jsonb_agg(jsonb_set(jsonb_set(plan, '{durationSeconds}',
               to_jsonb(LEAST(COALESCE((plan->>'durationSeconds')::integer, 30), 30)), true),
               '{distanceMeters}', 'null'::jsonb, true) ORDER BY position)
      FROM jsonb_array_elements(entry.sets) WITH ORDINALITY AS items(plan, position)
    ) ELSE entry.sets END
FROM "workout_templates" template, "exercises" original, "exercises" replacement
WHERE entry.template_key = template.key AND entry.exercise_id = original.id
  AND replacement.catalog_key = CASE original.catalog_key
    WHEN 'squat' THEN CASE WHEN template.location = 'gym' THEN 'squat-dumbbell' ELSE 'squat-overhead' END
    WHEN 'plank' THEN 'plank-transition'
    WHEN 'walk' THEN CASE WHEN template.location = 'gym' THEN 'walk-treadmill-incline' ELSE 'high-knee-wall' END
  END;

UPDATE "workout_templates" template
SET title = updates.title, description = updates.description, minutes = COALESCE(updates.minutes, template.minutes)
FROM (VALUES
    ('walking', 'Кардио на каждый день', 'Подъём коленей на месте с опорой о стену.', 15),
    ('starter-walk-home', 'Кардио у стены с паузой', 'Два коротких подхода подъёмов коленей у стены.', 15),
    ('starter-active-home', 'Кардио и лёгкий круг дома', 'Подъём коленей у стены чередуется с упражнениями для ног и корпуса.', NULL),
    ('base-endurance', 'Кардио у стены на выносливость', 'Три подхода подъёмов коленей у стены с паузами.', 15),
    ('base-conditioning-home', 'Активный день дома', 'Подъём коленей у стены, приседания с подъёмом рук и отжимания.', NULL),
    ('advanced-endurance', 'Интервалы кардио у стены', 'Четыре подхода подъёмов коленей у стены с паузами.', 15),
    ('advanced-active-home', 'Кардио и силовой блок дома', 'Два блока подъёмов коленей у стены, между ними упражнения с собственным весом.', NULL),
    ('starter-gym-basics', 'Первое занятие в зале', 'Ходьба на дорожке с наклоном, приседания с гантелью и упражнения с собственным весом.', NULL),
    ('starter-walk-gym', 'Ходьба на дорожке с наклоном', 'Непрерывная ходьба с наклоном в комфортном темпе.', NULL)
) AS updates(key, title, description, minutes)
WHERE template.key = updates.key;

-- Keep saved plans, sessions, and exercise goals linked to their original movements.
UPDATE "exercises" SET status = 'archived', updated_at = CURRENT_TIMESTAMP
WHERE catalog_key IN ('squat', 'plank', 'walk') AND status = 'active';

COMMIT;
