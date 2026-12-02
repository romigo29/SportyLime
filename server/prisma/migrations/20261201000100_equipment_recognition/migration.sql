CREATE TABLE "equipment" (
    "key" VARCHAR(40) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "recognition_description" TEXT NOT NULL,
    CONSTRAINT "equipment_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "exercise_equipment" (
    "exercise_id" BIGINT NOT NULL,
    "equipment_key" VARCHAR(40) NOT NULL,
    CONSTRAINT "exercise_equipment_pkey" PRIMARY KEY ("exercise_id", "equipment_key"),
    CONSTRAINT "exercise_equipment_exercise_id_fkey" FOREIGN KEY ("exercise_id") REFERENCES "exercises"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "exercise_equipment_equipment_key_fkey" FOREIGN KEY ("equipment_key") REFERENCES "equipment"("key") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "exercise_equipment_equipment_key_idx" ON "exercise_equipment"("equipment_key");

INSERT INTO "equipment" ("key", "name", "recognition_description") VALUES
('dumbbell', 'Гантели', 'Одна или несколько ручных гантелей. У каждой короткая рукоятка для одной руки и два утяжелённых конца: круглые, шестигранные или наборные. Штанга имеет длинный гриф, а гиря имеет одну дугообразную рукоятку над грузом.');

INSERT INTO "exercise_equipment" ("exercise_id", "equipment_key")
SELECT "id", 'dumbbell' FROM "exercises" WHERE "catalog_key" IN ('row', 'squat-dumbbell');
