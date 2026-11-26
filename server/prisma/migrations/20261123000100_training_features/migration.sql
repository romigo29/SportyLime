ALTER TABLE "users" ADD COLUMN "failed_login_attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "user_profiles"
    ADD COLUMN "primary_goal" VARCHAR(20) NOT NULL DEFAULT 'fitness',
    ADD COLUMN "training_types" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "height_cm" SMALLINT;
ALTER TABLE "exercises" ADD COLUMN "catalog_key" VARCHAR(40);
CREATE UNIQUE INDEX "exercises_catalog_key_key" ON "exercises"("catalog_key");
ALTER TABLE "workouts" ADD COLUMN "template_key" VARCHAR(40);
ALTER TABLE "workout_sessions"
    ADD COLUMN "workout_title" VARCHAR(150),
    ADD COLUMN "feeling" SMALLINT,
    ADD COLUMN "comment" TEXT;

INSERT INTO "muscle_groups" ("name") VALUES
('Грудные мышцы'), ('Мышцы спины'), ('Плечи'), ('Бицепс'), ('Трицепс'),
('Мышцы ног'), ('Ягодичные мышцы'), ('Мышцы кора')
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "metric_types" ("name", "unit") VALUES
('Масса тела', 'кг'), ('Обхват груди', 'см'), ('Обхват талии', 'см'),
('Обхват бедер', 'см'), ('Процент жира', '%')
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "exercises" ("catalog_key", "name", "description", "instructions", "difficulty", "measurement_type", "updated_at") VALUES
('squat', 'Приседания', 'Упражнение с собственным весом для ног и ягодиц.', 'Поставьте стопы примерно на ширине плеч. Согните колени и отведите таз назад, сохраняя опору на всю стопу. Опуститесь на комфортную глубину. Выпрямитесь, контролируя движение.', 'beginner', 'reps', CURRENT_TIMESTAMP),
('push-up', 'Отжимания', 'Упражнение для груди, плеч и трицепсов.', 'Поставьте ладони немного шире плеч. Удерживайте корпус прямым. Сгибайте локти и опускайте грудь к полу. Выпрямите руки, сохраняя положение корпуса. При необходимости используйте опору повыше.', 'beginner', 'reps', CURRENT_TIMESTAMP),
('plank', 'Планка на предплечьях', 'Статическое упражнение для мышц кора.', 'Поставьте локти под плечами. Упритесь носками в пол, выпрямите корпус. Дышите свободно и удерживайте положение без прогиба поясницы.', 'beginner', 'duration', CURRENT_TIMESTAMP),
('bridge', 'Ягодичный мостик', 'Упражнение для ягодиц и задней поверхности бедра.', 'Лягте на спину, согните ноги и поставьте стопы на пол. Поднимите таз до прямой линии от плеч до колен. Плавно опуститесь.', 'beginner', 'reps', CURRENT_TIMESTAMP),
('row', 'Тяга гантели в наклоне', 'Упражнение для мышц спины с опорой на скамью.', 'Опритесь свободной рукой о скамью, удерживая спину ровной. Из нижнего положения потяните локоть к тазу. Опустите гантель контролируемо и повторите на другую сторону.', 'intermediate', 'weight_reps', CURRENT_TIMESTAMP),
('walk', 'Быстрая ходьба', 'Кардиоупражнение для развития выносливости.', 'Начните в спокойном темпе. Ускорьтесь до комфортного ритма, при котором можете говорить. Сохраняйте естественный шаг и снизьте темп в конце.', 'beginner', 'distance_duration', CURRENT_TIMESTAMP),
('squat-dumbbell', 'Приседания с гантелью', 'Упражнение для ног и ягодиц с нагрузкой.', 'Держите гантель у груди. Опуститесь, сгибая колени и отводя таз назад. Сохраняйте опору на всю стопу. Вернитесь в стойку.', 'intermediate', 'weight_reps', CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO UPDATE SET "catalog_key" = EXCLUDED."catalog_key" WHERE "exercises"."catalog_key" IS NULL;

INSERT INTO "exercise_muscle_groups" ("exercise_id", "muscle_group_id")
SELECT e."id", m."id" FROM (VALUES
    ('squat', 'Мышцы ног'), ('squat', 'Ягодичные мышцы'),
    ('push-up', 'Грудные мышцы'), ('push-up', 'Плечи'), ('push-up', 'Трицепс'),
    ('plank', 'Мышцы кора'), ('bridge', 'Ягодичные мышцы'), ('bridge', 'Мышцы ног'),
    ('row', 'Мышцы спины'), ('row', 'Бицепс'), ('walk', 'Мышцы ног'),
    ('squat-dumbbell', 'Мышцы ног'), ('squat-dumbbell', 'Ягодичные мышцы')
) AS links(key, muscle)
JOIN "exercises" e ON e."catalog_key" = links.key
JOIN "muscle_groups" m ON m."name" = links.muscle
ON CONFLICT DO NOTHING;

INSERT INTO "exercise_media" ("exercise_id", "media_type", "url", "caption")
SELECT "id", 'image', '/exercise-demos/' || "catalog_key" || '.png', 'Положения тела при выполнении упражнения'
FROM "exercises" WHERE "catalog_key" IN ('squat', 'push-up', 'plank', 'bridge', 'row', 'walk', 'squat-dumbbell')
ON CONFLICT ("exercise_id", "sort_order") DO NOTHING;
