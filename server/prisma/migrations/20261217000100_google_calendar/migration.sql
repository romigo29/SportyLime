CREATE TABLE "google_calendar_connections" (
    "user_id" BIGINT PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "refresh_token" TEXT NOT NULL
);
