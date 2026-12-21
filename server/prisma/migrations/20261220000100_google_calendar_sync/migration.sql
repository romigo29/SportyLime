ALTER TABLE "google_calendar_connections" ADD COLUMN "auto_sync" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "scheduled_workouts"
    ADD COLUMN "google_calendar_event_id" VARCHAR(32),
    ADD COLUMN "google_calendar_sync_error" TEXT;
