BEGIN;

CREATE TEMP TABLE gym_equipment_seed (
    equipment_key TEXT,
    equipment_name TEXT,
    visual_description TEXT,
    exercise_key TEXT,
    exercise_name TEXT,
    exercise_description TEXT,
    instructions TEXT,
    difficulty TEXT,
    measurement_type TEXT,
    muscles TEXT[]
) ON COMMIT DROP;

INSERT INTO gym_equipment_seed VALUES
('bench-press-bench', 'Скамья для жима лёжа',
 'Narrow flat padded bench, standalone or with free-bar hooks above its head end.',
 'dumbbell-flat-bench-press', 'Жим гантелей лёжа на скамье',
 'Горизонтальный жим для грудных мышц. Для упражнения понадобится пара гантелей.',
 'Лягте на скамью и поставьте стопы на пол. Поднимите гантели над грудью. Плавно опустите их до комфортной глубины и выжмите вверх.',
 'intermediate', 'weight_reps', ARRAY['Грудные мышцы', 'Трицепс']),
('smith-machine', 'Тренажёр Смита',
 'Barbell permanently attached at both ends to sliding carriages on two vertical or tilted rails, with locking hooks.',
 'smith-squat', 'Приседания в тренажёре Смита',
 'Приседания с грифом на направляющих для ног и ягодиц.',
 'Настройте высоту грифа и страховочные ограничители. Поставьте стопы устойчиво и снимите гриф с фиксаторов. Опуститесь на комфортную глубину и выпрямитесь. В конце закрепите гриф.',
 'intermediate', 'weight_reps', ARRAY['Мышцы ног', 'Ягодичные мышцы']),
('cable-crossover', 'Кроссовер',
 'Two separated cable towers with independent pulleys and handles, open space between them, often height-adjustable.',
 'cable-crossover-fly', 'Сведение рук в кроссовере',
 'Сведение рукояток тросового тренажёра перед корпусом.',
 'Установите рукоятки на удобной высоте и встаньте между стойками. Слегка согните локти. Сведите рукоятки перед грудью и плавно разведите руки обратно.',
 'intermediate', 'weight_reps', ARRAY['Грудные мышцы']),
('lat-pulldown', 'Тяга верхнего блока (lat pulldown)',
 'Seat with thigh restraints below overhead grips for a vertical pull. The grips may hang from a cable or be mounted on overhead levers.',
 'lat-pulldown-seated', 'Тяга верхнего блока к груди',
 'Вертикальная тяга сидя для мышц спины.',
 'Сядьте и настройте валики для фиксации бёдер. Возьмитесь за рукоять и потяните её к верхней части груди, направляя локти вниз. Плавно выпрямите руки.',
 'intermediate', 'weight_reps', ARRAY['Мышцы спины', 'Бицепс']),
('exercise-bike', 'Велотренажёр',
 'Stationary frame with two cycling pedals on cranks, a saddle or recumbent seat, and a flywheel or drive housing.',
 'stationary-bike-cardio', 'Езда на велотренажёре',
 'Кардиотренировка на стационарном велосипеде.',
 'Отрегулируйте сиденье так, чтобы в дальнем положении педали колено оставалось слегка согнутым. Начните крутить педали с лёгким сопротивлением и постепенно выйдите на комфортный темп.',
 'beginner', 'distance_duration', ARRAY['Мышцы ног']),
('rowing-machine', 'Гребной тренажёр',
 'Cardio rower with a sliding seat on a long low rail, footrests and one chain or strap handle at the front.',
 'rowing-machine-cardio', 'Гребля на тренажёре',
 'Кардиоупражнение с циклической работой ног, спины и рук.',
 'Зафиксируйте стопы. Начните гребок толчком ног, затем подключите корпус и подтяните рукоять. Возвращайтесь в обратном порядке: руки, корпус, ноги.',
 'beginner', 'distance_duration', ARRAY['Мышцы ног', 'Мышцы спины']),
('pec-deck', 'Бабочка (pec deck)',
 'Chest fly machine with a seat, backrest and two side arms that pivot inward in an arc, with vertical grips or forearm pads.',
 'pec-deck-fly', 'Сведение рук в тренажёре «Бабочка»',
 'Сведение рычагов перед корпусом для грудных мышц.',
 'Настройте сиденье так, чтобы рукояти были примерно на уровне груди. Обопритесь на спинку. Плавно сведите рычаги перед собой и вернитесь в исходное положение.',
 'beginner', 'weight_reps', ARRAY['Грудные мышцы']),
('assisted-dip-chin', 'Гравитрон',
 'Tall pull-up or dip frame with steps and a moving counterweighted knee pad or foot platform.',
 'assisted-pull-up', 'Подтягивания в гравитроне',
 'Подтягивания с поддержкой противовеса. В журнале фиксируется число повторений.',
 'Выберите комфортную помощь. Возьмитесь за верхние рукояти и разместите колени или стопы на подвижной опоре согласно конструкции тренажёра. Подтянитесь и плавно опуститесь.',
 'intermediate', 'reps', ARRAY['Мышцы спины', 'Бицепс']),
('leg-press', 'Тренажёр для жима ногами',
 'Seat and backrest facing a wide footplate, without shoulder pads. On angled presses the seat is at the bottom and the raised footplate rides on the rails.',
 'machine-leg-press', 'Жим ногами в тренажёре',
 'Жим платформы ногами с опорой спины на сиденье.',
 'Сядьте и поставьте стопы на платформу. Отрегулируйте положение так, чтобы спина и таз имели опору. Согните ноги до комфортной глубины и плавно выжмите платформу.',
 'intermediate', 'weight_reps', ARRAY['Мышцы ног', 'Ягодичные мышцы']),
('leg-curl', 'Тренажёр для сгибания ног',
 'Lever roller presses against the back of the lower legs. Seated models have a thigh restraint, prone models have a long face-down bench and heel roller.',
 'machine-leg-curl', 'Сгибание ног в тренажёре',
 'Сгибание коленей с сопротивлением для задней поверхности бедра. Подходит для версии сидя или лёжа.',
 'Настройте тренажёр так, чтобы колено находилось рядом с осью рычага, а валик опирался на заднюю часть голени. Согните ноги и плавно вернитесь в исходное положение.',
 'beginner', 'weight_reps', ARRAY['Мышцы ног']),
('hip-abduction', 'Тренажёр для разведения ног',
 'Seat and backrest with separate footrests and two pads pushed out by the outer thighs. Dual machines may have reversible pads.',
 'machine-hip-abduction', 'Разведение ног в тренажёре',
 'Отведение бёдер сидя с сопротивлением.',
 'Сядьте, расположите подушки с внешней стороны бёдер и поставьте стопы на опоры. Разведите колени в комфортной амплитуде и медленно сведите их.',
 'beginner', 'weight_reps', ARRAY['Ягодичные мышцы']),
('leg-extension', 'Тренажёр для разгибания ног',
 'Seat with a backrest and one horizontal roller in front of both shins that rises when the knees straighten.',
 'machine-leg-extension', 'Разгибание ног в тренажёре',
 'Разгибание коленей сидя с сопротивлением.',
 'Отрегулируйте спинку и валик. Совместите колени с осью вращения рычага и расположите валик перед нижней частью голеней. Плавно выпрямите и согните ноги.',
 'beginner', 'weight_reps', ARRAY['Мышцы ног']),
('hack-squat', 'Гакк-машина',
 'Standing squat sled with a backrest and two overhead shoulder pads on the same sliding carriage. The fixed footplate is at the bottom of the rails.',
 'machine-hack-squat', 'Гакк-приседания',
 'Приседания с поддержкой спины и плеч в тренажёре.',
 'Прижмите спину к опоре, расположите плечи под подушками и поставьте стопы на платформу. Освободите фиксаторы, опуститесь в комфортный присед и выпрямитесь. Закрепите каретку после подхода.',
 'intermediate', 'weight_reps', ARRAY['Мышцы ног', 'Ягодичные мышцы']),
('low-cable-row', 'Тяга нижнего блока',
 'Fixed seat or bench facing a low cable outlet with a pull handle and braced footrests. Horizontal pull, no sliding seat.',
 'seated-low-cable-row', 'Тяга нижнего блока сидя',
 'Горизонтальная тяга троса для мышц спины.',
 'Сядьте и поставьте стопы на упоры. Потяните рукоять к нижней части корпуса, направляя локти назад. Плавно выпрямите руки, сохраняя устойчивое положение корпуса.',
 'intermediate', 'weight_reps', ARRAY['Мышцы спины', 'Бицепс']),
('hammer-chest-press', 'Хаммер для жима от груди',
 'Seated lever chest press with a backrest behind the user and rigid arms pushed forward. Often plate-loaded.',
 'hammer-chest-press-seated', 'Жим от груди в хаммере',
 'Жим рычагов сидя для грудных мышц.',
 'Выставьте сиденье так, чтобы рукояти были на уровне груди. Обопритесь на спинку, выжмите рукояти вперёд и контролируемо вернитесь в исходное положение.',
 'intermediate', 'weight_reps', ARRAY['Грудные мышцы', 'Трицепс']),
('hammer-row', 'Хаммер для тяги',
 'Seated lever row with a chest pad in front of the user and rigid arms pulled toward the body. Often plate-loaded.',
 'hammer-row-seated', 'Тяга в хаммере',
 'Рычажная тяга для мышц спины.',
 'Настройте сиденье и грудной упор, если он предусмотрен. Возьмитесь за рукояти и потяните их к корпусу, направляя локти назад. Плавно вернитесь в исходное положение.',
 'intermediate', 'weight_reps', ARRAY['Мышцы спины', 'Бицепс']);

INSERT INTO "equipment" ("key", "name", "recognition_description")
SELECT equipment_key, equipment_name, visual_description FROM gym_equipment_seed
ON CONFLICT ("key") DO UPDATE SET "recognition_description" = EXCLUDED."recognition_description";

INSERT INTO "exercises" ("catalog_key", "name", "description", "instructions", "difficulty", "measurement_type", "updated_at")
SELECT exercise_key, exercise_name, exercise_description, instructions, difficulty, measurement_type, CURRENT_TIMESTAMP
FROM gym_equipment_seed
ON CONFLICT DO NOTHING;

INSERT INTO "exercise_equipment" ("exercise_id", "equipment_key")
SELECT COALESCE(by_key.id, by_name.id), seed.equipment_key
FROM gym_equipment_seed seed
LEFT JOIN "exercises" by_key ON by_key.catalog_key = seed.exercise_key
LEFT JOIN "exercises" by_name ON by_name.name = seed.exercise_name
WHERE COALESCE(by_key.id, by_name.id) IS NOT NULL
ON CONFLICT DO NOTHING;

INSERT INTO "exercise_equipment" ("exercise_id", "equipment_key")
SELECT link.exercise_id, 'dumbbell'
FROM "exercise_equipment" link
JOIN "exercises" exercise ON exercise.id = link.exercise_id
WHERE link.equipment_key = 'bench-press-bench'
  AND (exercise.catalog_key = 'dumbbell-flat-bench-press' OR exercise.name = 'Жим гантелей лёжа на скамье')
ON CONFLICT DO NOTHING;

INSERT INTO "exercise_muscle_groups" ("exercise_id", "muscle_group_id")
SELECT exercise.id, muscle.id
FROM gym_equipment_seed seed
JOIN "exercises" exercise ON exercise.catalog_key = seed.exercise_key
JOIN "muscle_groups" muscle ON muscle.name = ANY(seed.muscles)
ON CONFLICT DO NOTHING;

COMMIT;
