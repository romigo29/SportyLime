BEGIN;

INSERT INTO "equipment" ("key", "name", "recognition_description") VALUES
('kettlebell', 'Гиря', 'Цельный груз округлой или угловатой формы с одной выступающей дугообразной рукояткой над корпусом. Между рукояткой и корпусом заметен проём. Груз находится под рукояткой.'),
('barbell', 'Штанга', 'Длинный прямой или изогнутый гриф с центральной зоной захвата для двух рук и посадочными концами по обе стороны. На концах могут находиться диски или несъёмные грузы. Гриф остаётся длинным и без дисков.')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "exercises" ("catalog_key", "name", "description", "instructions", "difficulty", "measurement_type", "updated_at") VALUES
('squat-kettlebell', 'Приседания с гирей у груди', 'Приседания для ног и ягодичных мышц с гирей перед корпусом.', 'Возьмите гирю двумя руками и удерживайте её близко к груди. Согните колени, опуститесь на комфортную глубину и выпрямитесь, сохраняя опору на всю стопу.', 'intermediate', 'weight_reps', CURRENT_TIMESTAMP),
('deadlift-barbell', 'Становая тяга со штангой', 'Подъём штанги с пола с нагрузкой на ноги, ягодичные мышцы и спину.', 'Встаньте так, чтобы гриф был над серединой стоп. Отведите таз назад, согните колени и возьмитесь за гриф двумя руками. Выпрямите ноги и корпус, ведя гриф близко к телу. Опустите штангу контролируемым движением.', 'intermediate', 'weight_reps', CURRENT_TIMESTAMP)
ON CONFLICT DO NOTHING;

INSERT INTO "exercise_equipment" ("exercise_id", "equipment_key")
SELECT e."id", links.equipment_key FROM (VALUES
    ('squat-kettlebell', 'Приседания с гирей у груди', 'kettlebell'),
    ('deadlift-barbell', 'Становая тяга со штангой', 'barbell')
) AS links(catalog_key, name, equipment_key)
JOIN "exercises" e ON e."catalog_key" = links.catalog_key OR e."name" = links.name
ON CONFLICT DO NOTHING;

INSERT INTO "exercise_muscle_groups" ("exercise_id", "muscle_group_id")
SELECT e."id", m."id" FROM (VALUES
    ('squat-kettlebell', 'Мышцы ног'),
    ('squat-kettlebell', 'Ягодичные мышцы'),
    ('deadlift-barbell', 'Мышцы ног'),
    ('deadlift-barbell', 'Ягодичные мышцы'),
    ('deadlift-barbell', 'Мышцы спины')
) AS links(catalog_key, muscle)
JOIN "exercises" e ON e."catalog_key" = links.catalog_key
JOIN "muscle_groups" m ON m."name" = links.muscle
ON CONFLICT DO NOTHING;

COMMIT;
