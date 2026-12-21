BEGIN;

INSERT INTO "workout_templates" ("key", "title", "description", "level", "location", "type", "goals", "minutes", "weekly") VALUES
    ('expanded-home-easy', 'Домашний старт без инвентаря', 'Мягкая силовая тренировка для начала занятий.', 'beginner', 'home', 'strength', ARRAY['fitness', 'strength', 'muscle'], 15, 3),
    ('expanded-home-strength', 'Домашняя силовая тренировка', 'Грудь, ноги и мышцы корпуса.', 'beginner', 'home', 'strength', ARRAY['muscle', 'strength'], 25, 3),
    ('expanded-core-home', 'Кор без оборудования', 'Скручивания и контроль положения корпуса.', 'beginner', 'both', 'strength', ARRAY['fitness', 'muscle'], 15, 3),
    ('expanded-home-cardio', 'Кардио дома без инвентаря', 'Короткие интервалы движения с отдыхом.', 'beginner', 'home', 'cardio', ARRAY['endurance', 'weight', 'fitness'], 15, 3),
    ('expanded-hiit-home', 'Интервальное кардио дома', 'Бёрпи и динамические упражнения в коротких сериях.', 'intermediate', 'home', 'hiit', ARRAY['endurance', 'weight'], 20, 3),
    ('expanded-rope-cardio', 'Интервалы со скакалкой', 'Кардиосессия со скакалкой и короткими паузами.', 'beginner', 'both', 'cardio', ARRAY['endurance', 'weight'], 15, 3),
    ('expanded-chest-barbell', 'Грудь со штангой в зале', 'Горизонтальный и наклонный жим с разведением гантелей.', 'intermediate', 'gym', 'strength', ARRAY['strength', 'muscle'], 40, 3),
    ('expanded-chest-machines', 'Грудь и трицепс в зале', 'Жимы в Смите и с гантелями, затем гравитрон.', 'intermediate', 'gym', 'strength', ARRAY['muscle', 'strength'], 35, 3),
    ('expanded-shoulders-dumbbells', 'Плечи с гантелями', 'Жим и подъёмы на переднюю, среднюю и заднюю дельты.', 'intermediate', 'gym', 'strength', ARRAY['muscle', 'strength'], 35, 3),
    ('expanded-shoulders-gym', 'Плечи в тренажёрах', 'Жим на плечи и точечная работа на дельты.', 'intermediate', 'gym', 'strength', ARRAY['muscle', 'strength'], 25, 3),
    ('expanded-biceps', 'Бицепс в зале', 'Сгибания со штангой, гантелями и на блоке.', 'beginner', 'gym', 'strength', ARRAY['muscle', 'strength'], 25, 3),
    ('expanded-triceps', 'Трицепс в зале', 'Разгибания с разным положением рук и гравитрон.', 'intermediate', 'gym', 'strength', ARRAY['muscle', 'strength'], 30, 3),
    ('expanded-back-barbell', 'Спина и подтягивания', 'Вертикальная и горизонтальная тяга, затем разгибание корпуса.', 'intermediate', 'gym', 'strength', ARRAY['strength', 'muscle'], 35, 3),
    ('expanded-back-cables', 'Спина на турнике и блоках', 'Подтягивания обратным хватом и тяги для широчайших.', 'intermediate', 'gym', 'strength', ARRAY['muscle', 'strength'], 30, 3),
    ('expanded-leg-strength', 'Ноги со штангой', 'Приседания, зашагивания, сведение бёдер и икры.', 'intermediate', 'gym', 'strength', ARRAY['strength', 'muscle'], 40, 3),
    ('expanded-posterior-legs', 'Задняя поверхность ног', 'Румынская тяга, выпады и тренажёры для ног.', 'intermediate', 'gym', 'strength', ARRAY['muscle', 'strength'], 35, 3),
    ('expanded-glutes-gym', 'Ягодичные мышцы в зале', 'Мостик со штангой, румынская тяга и отведения.', 'intermediate', 'gym', 'strength', ARRAY['muscle', 'strength'], 35, 3),
    ('expanded-kettlebell', 'Функциональная тренировка с гирей', 'Махи, приседания и стабилизация корпуса.', 'intermediate', 'gym', 'functional', ARRAY['fitness', 'endurance', 'strength'], 25, 3),
    ('expanded-core-gym', 'Кор на турнике и блоке', 'Подъёмы ног, скручивания на блоке и повороты корпуса.', 'intermediate', 'gym', 'strength', ARRAY['fitness', 'muscle'], 20, 3),
    ('expanded-cardio-gym', 'Эллипс и лестница', 'Два кардиоотрезка на разных тренажёрах.', 'beginner', 'gym', 'cardio', ARRAY['endurance', 'weight', 'fitness'], 30, 3),
    ('expanded-stretch', 'Базовая растяжка всего тела', 'Спокойная растяжка ног, ягодиц, спины и плеч.', 'beginner', 'both', 'stretching', ARRAY['fitness', 'endurance'], 15, 3),
    ('expanded-mobility', 'Подвижность после тренировки', 'Комплексное движение, растяжка ног и корпуса.', 'intermediate', 'both', 'stretching', ARRAY['fitness'], 15, 3);

INSERT INTO "workout_template_exercises" ("template_key", "position", "exercise_id", "sets")
SELECT plan.template_key, plan.position,
    (SELECT id FROM "exercises" WHERE catalog_key = plan.catalog_key),
    (
        SELECT jsonb_agg(jsonb_build_object(
            'reps', plan.reps, 'weight', NULL, 'durationSeconds', plan.seconds,
            'distanceMeters', NULL, 'restSeconds', plan.rest
        ) ORDER BY set_number)
        FROM generate_series(1, plan.set_count) AS generated(set_number)
    )
FROM (VALUES
    ('expanded-home-easy', 1, 'wall-push-up', 2, 8, NULL, 45),
    ('expanded-home-easy', 2, 'squat-overhead', 2, 8, NULL, 45),
    ('expanded-home-easy', 3, 'bridge', 2, 10, NULL, 45),
    ('expanded-home-easy', 4, 'dead-bug', 2, 8, NULL, 30),
    ('expanded-home-strength', 1, 'kneeling-push-up', 3, 8, NULL, 60),
    ('expanded-home-strength', 2, 'walking-lunge', 3, 10, NULL, 60),
    ('expanded-home-strength', 3, 'bridge', 3, 12, NULL, 60),
    ('expanded-home-strength', 4, 'crunch-floor', 2, 10, NULL, 45),
    ('expanded-core-home', 1, 'crunch-floor', 2, 12, NULL, 45),
    ('expanded-core-home', 2, 'reverse-crunch', 2, 10, NULL, 45),
    ('expanded-core-home', 3, 'dead-bug', 2, 8, NULL, 45),
    ('expanded-home-cardio', 1, 'jumping-jack', 3, NULL, 45, 30),
    ('expanded-home-cardio', 2, 'mountain-climber', 3, NULL, 30, 30),
    ('expanded-home-cardio', 3, 'high-knee-wall', 3, NULL, 45, 30),
    ('expanded-hiit-home', 1, 'burpee', 3, 6, NULL, 60),
    ('expanded-hiit-home', 2, 'jumping-jack', 3, NULL, 45, 40),
    ('expanded-hiit-home', 3, 'mountain-climber', 3, NULL, 30, 40),
    ('expanded-rope-cardio', 1, 'jump-rope', 5, NULL, 60, 45),
    ('expanded-rope-cardio', 2, 'jumping-jack', 2, NULL, 45, 30),
    ('expanded-chest-barbell', 1, 'barbell-bench-press', 3, 8, NULL, 120),
    ('expanded-chest-barbell', 2, 'barbell-incline-bench-press', 3, 8, NULL, 120),
    ('expanded-chest-barbell', 3, 'dumbbell-fly', 3, 10, NULL, 75),
    ('expanded-chest-machines', 1, 'smith-bench-press', 3, 8, NULL, 90),
    ('expanded-chest-machines', 2, 'dumbbell-incline-bench-press', 3, 10, NULL, 90),
    ('expanded-chest-machines', 3, 'assisted-chest-dip', 3, 8, NULL, 75),
    ('expanded-shoulders-dumbbells', 1, 'dumbbell-seated-shoulder-press', 3, 10, NULL, 90),
    ('expanded-shoulders-dumbbells', 2, 'dumbbell-lateral-raise', 3, 12, NULL, 60),
    ('expanded-shoulders-dumbbells', 3, 'dumbbell-front-raise', 2, 10, NULL, 60),
    ('expanded-shoulders-dumbbells', 4, 'dumbbell-reverse-fly', 3, 12, NULL, 60),
    ('expanded-shoulders-gym', 1, 'lever-shoulder-press', 3, 10, NULL, 90),
    ('expanded-shoulders-gym', 2, 'cable-lateral-raise', 3, 12, NULL, 60),
    ('expanded-shoulders-gym', 3, 'dumbbell-reverse-fly', 2, 12, NULL, 60),
    ('expanded-biceps', 1, 'barbell-curl', 2, 10, NULL, 60),
    ('expanded-biceps', 2, 'dumbbell-biceps-curl', 2, 10, NULL, 60),
    ('expanded-biceps', 3, 'dumbbell-hammer-curl', 2, 10, NULL, 60),
    ('expanded-biceps', 4, 'cable-curl', 2, 12, NULL, 60),
    ('expanded-biceps', 5, 'lever-preacher-curl', 2, 10, NULL, 60),
    ('expanded-triceps', 1, 'cable-rope-pushdown', 2, 12, NULL, 60),
    ('expanded-triceps', 2, 'cable-overhead-triceps-extension', 2, 10, NULL, 60),
    ('expanded-triceps', 3, 'dumbbell-overhead-triceps-extension', 2, 10, NULL, 60),
    ('expanded-triceps', 4, 'barbell-skull-crusher', 2, 10, NULL, 75),
    ('expanded-triceps', 5, 'assisted-triceps-dip', 2, 8, NULL, 75),
    ('expanded-back-barbell', 1, 'pull-up', 3, 6, NULL, 90),
    ('expanded-back-barbell', 2, 'barbell-bent-over-row', 3, 8, NULL, 120),
    ('expanded-back-barbell', 3, 'hyperextension', 3, 10, NULL, 60),
    ('expanded-back-cables', 1, 'chin-up', 3, 6, NULL, 90),
    ('expanded-back-cables', 2, 'lat-pulldown-seated', 3, 10, NULL, 75),
    ('expanded-back-cables', 3, 'cable-straight-arm-pulldown', 3, 12, NULL, 60),
    ('expanded-leg-strength', 1, 'barbell-full-squat', 3, 8, NULL, 120),
    ('expanded-leg-strength', 2, 'dumbbell-step-up', 3, 10, NULL, 75),
    ('expanded-leg-strength', 3, 'lever-seated-hip-adduction', 2, 12, NULL, 60),
    ('expanded-leg-strength', 4, 'dumbbell-standing-calf-raise', 3, 12, NULL, 60),
    ('expanded-posterior-legs', 1, 'barbell-romanian-deadlift', 3, 8, NULL, 120),
    ('expanded-posterior-legs', 2, 'dumbbell-rear-lunge', 3, 10, NULL, 75),
    ('expanded-posterior-legs', 3, 'lever-lying-leg-curl', 3, 10, NULL, 60),
    ('expanded-posterior-legs', 4, 'lever-seated-calf-raise', 3, 12, NULL, 60),
    ('expanded-glutes-gym', 1, 'barbell-glute-bridge', 3, 10, NULL, 90),
    ('expanded-glutes-gym', 2, 'dumbbell-romanian-deadlift', 3, 10, NULL, 90),
    ('expanded-glutes-gym', 3, 'cable-standing-hip-extension', 3, 12, NULL, 60),
    ('expanded-glutes-gym', 4, 'machine-hip-abduction', 2, 12, NULL, 60),
    ('expanded-kettlebell', 1, 'kettlebell-swing', 3, 12, NULL, 75),
    ('expanded-kettlebell', 2, 'squat-kettlebell', 3, 10, NULL, 75),
    ('expanded-kettlebell', 3, 'dead-bug', 3, 8, NULL, 45),
    ('expanded-core-gym', 1, 'hanging-leg-raise', 3, 8, NULL, 60),
    ('expanded-core-gym', 2, 'cable-kneeling-crunch', 3, 12, NULL, 60),
    ('expanded-core-gym', 3, 'russian-twist', 2, 12, NULL, 45),
    ('expanded-cardio-gym', 1, 'elliptical-cardio', 1, NULL, 720, 60),
    ('expanded-cardio-gym', 2, 'stepmill-cardio', 1, NULL, 480, 60),
    ('expanded-cardio-gym', 3, 'elliptical-cardio', 1, NULL, 300, 0),
    ('expanded-stretch', 1, 'hamstring-stretch', 2, NULL, 30, 20),
    ('expanded-stretch', 2, 'rear-deltoid-stretch', 2, NULL, 30, 20),
    ('expanded-stretch', 3, 'kneeling-lat-stretch', 2, NULL, 30, 20),
    ('expanded-stretch', 4, 'seated-glute-stretch', 2, NULL, 30, 20),
    ('expanded-stretch', 5, 'calf-wall-stretch', 2, NULL, 30, 20),
    ('expanded-mobility', 1, 'world-greatest-stretch', 3, NULL, 35, 20),
    ('expanded-mobility', 2, 'hamstring-stretch', 2, NULL, 30, 20),
    ('expanded-mobility', 3, 'seated-glute-stretch', 2, NULL, 30, 20),
    ('expanded-mobility', 4, 'kneeling-lat-stretch', 2, NULL, 30, 20)
) AS plan(template_key, position, catalog_key, set_count, reps, seconds, rest);

-- Update the original templates only where their default exercises are still in place.
UPDATE "workout_template_exercises" entry
SET exercise_id = replacement.id
FROM (VALUES
    ('starter-muscle-home', 1, 'push-up', 'kneeling-push-up'),
    ('base-muscle-gym', 3, 'push-up', 'dumbbell-incline-bench-press'),
    ('advanced-strength-gym', 2, 'squat-kettlebell', 'barbell-full-squat'),
    ('advanced-strength-gym', 3, 'row', 'barbell-bent-over-row')
) AS mapping(template_key, position, old_key, new_key)
JOIN exercises original ON original.catalog_key = mapping.old_key
JOIN exercises replacement ON replacement.catalog_key = mapping.new_key
WHERE entry.template_key = mapping.template_key
  AND entry.position = mapping.position AND entry.exercise_id = original.id;

UPDATE "workout_templates"
SET description = 'Становая тяга, приседания и тяга штанги в наклоне. Рабочий вес подберите сами.'
WHERE key = 'advanced-strength-gym'
  AND description = 'Становая тяга, приседания с гирей и тяга гантели. Рабочий вес подберите сами.'
  AND EXISTS (
      SELECT 1 FROM workout_template_exercises entry JOIN exercises e ON e.id = entry.exercise_id
      WHERE entry.template_key = workout_templates.key AND entry.position = 2 AND e.catalog_key = 'barbell-full-squat'
  )
  AND EXISTS (
      SELECT 1 FROM workout_template_exercises entry JOIN exercises e ON e.id = entry.exercise_id
      WHERE entry.template_key = workout_templates.key AND entry.position = 3 AND e.catalog_key = 'barbell-bent-over-row'
  );

COMMIT;
