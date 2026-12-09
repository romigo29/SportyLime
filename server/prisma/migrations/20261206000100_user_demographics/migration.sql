ALTER TABLE "users"
    ADD COLUMN "sex" VARCHAR(10),
    ADD COLUMN "birth_date" DATE,
    ADD CONSTRAINT "users_sex_check" CHECK ("sex" IN ('male', 'female'));
