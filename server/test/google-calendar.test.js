import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/google_calendar_mock";
process.env.JWT_SECRET = "google-calendar-test-secret";
process.env.GOOGLE_CALENDAR_CLIENT_ID = "test-client";
process.env.GOOGLE_CALENDAR_CLIENT_SECRET = "test-secret";
process.env.GOOGLE_CALENDAR_TOKEN_KEY = "11".repeat(32);

const { prisma } = await import("../src/lib/prisma.js");
const { availability, connect, connectionUrl, deleteReminder, saveReminder, setAutomaticSync, syncScheduledWorkouts } =
  await import("../src/modules/google-calendar/google-calendar.js");

test("Google Calendar connects and manages only this user's reminders in free time", async (t) => {
  const userId = 12n;
  const eventId = "a".repeat(32);
  const foreignId = "b".repeat(32);
  const tomorrow = new Date(Date.now() + 24 * 60 * 60_000);
  const start = new Date(Math.ceil(tomorrow.getTime() / 900_000) * 900_000);
  const end = new Date(start.getTime() + 60 * 60_000);
  const input = { workoutId: 7n, start, durationMinutes: 60, reminderMinutes: 15 };
  const consent = new URL(connectionUrl(userId).url).searchParams;
  const events = new Map([[foreignId, { id: foreignId, etag: '"other"' }]]);
  let credentials;
  let busy = [{ start: start.toISOString(), end: end.toISOString() }];
  let inserts = 0;
  let rejectPatch = false;

  const { googleCalendarConnection, workout, scheduledWorkout, userProfile } = prisma;
  t.after(() => Object.assign(prisma, { googleCalendarConnection, workout, scheduledWorkout, userProfile }));
  prisma.googleCalendarConnection = {
    upsert: async ({ create }) => { credentials = create; },
    findUnique: async ({ where }) => where.userId === credentials?.userId ? credentials : null,
    updateMany: async ({ where, data }) => {
      if (where.userId !== credentials?.userId) return { count: 0 };
      Object.assign(credentials, data);
      return { count: 1 };
    }
  };
  prisma.workout = {
    findFirst: async ({ where }) => where.userId === userId && where.id === input.workoutId ? { title: "Ноги" } : null
  };
  t.mock.method(globalThis, "fetch", async (address, options) => {
    const url = new URL(address);
    if (url.hostname === "oauth2.googleapis.com") {
      if (options.body.get("grant_type") === "authorization_code") {
        assert.equal(createHash("sha256").update(options.body.get("code_verifier")).digest("base64url"), consent.get("code_challenge"));
        return Response.json({ access_token: "access", refresh_token: "refresh", scope: consent.get("scope") });
      }
      assert.equal(options.body.get("refresh_token"), "refresh");
      return Response.json({ access_token: "access" });
    }
    assert.equal(options.headers.Authorization, "Bearer access");
    if (url.pathname.endsWith("/freeBusy")) {
      return Response.json({ calendars: { primary: { busy } } });
    }
    if (url.pathname.endsWith("/events")) {
      if (options.method === "GET") return Response.json({ items: [...events.values()] });
      const body = JSON.parse(options.body);
      inserts++;
      assert.equal(body.transparency, "transparent");
      assert.equal(body.reminders.overrides[0].method, "popup");
      const event = { ...body, etag: '"v1"' };
      events.set(body.id, event);
      return Response.json(event);
    }
    const id = url.pathname.split("/").at(-1);
    const event = events.get(id);
    if (!event) return Response.json({}, { status: 404 });
    if (options.method === "GET") return Response.json(event);
    assert.equal(options.headers["If-Match"], event.etag);
    if (options.method === "PATCH") {
      if (rejectPatch) return Response.json({}, { status: 412 });
      const updated = { ...event, ...JSON.parse(options.body), etag: '"v2"' };
      events.set(id, updated);
      return Response.json(updated);
    }
    assert.equal(options.method, "DELETE");
    events.delete(id);
    return new Response(null, { status: 204 });
  });

  const callback = { code: "authorization-code", state: consent.get("state") };
  await assert.rejects(connect(13n, callback), { status: 400 });
  await connect(userId, callback);
  assert.notEqual(credentials.refreshToken, "refresh");
  await assert.rejects(saveReminder(userId, input, eventId, true), { status: 409 });
  assert.equal(inserts, 0);
  busy = [];
  const created = await saveReminder(userId, input, eventId, true);
  assert.equal(created.title, "Тренировка: Ноги");
  assert.deepEqual(await saveReminder(userId, input, eventId, true), created);
  assert.equal(inserts, 1);
  await assert.rejects(saveReminder(userId, input, "c".repeat(32), true), { status: 409 });
  const moved = { ...input, start: new Date(start.getTime() + 15 * 60_000), reminderMinutes: 30 };
  rejectPatch = true;
  await assert.rejects(saveReminder(userId, moved, eventId, false), { status: 409 });
  rejectPatch = false;
  assert.equal((await saveReminder(userId, moved, eventId, false)).reminderMinutes, 30);
  assert.deepEqual((await availability(userId, { from: start, to: end })).reminders.map(({ id }) => id), [eventId]);
  await assert.rejects(deleteReminder(userId, foreignId), { status: 404 });
  await deleteReminder(userId, eventId);
  await deleteReminder(userId, eventId);
  assert.deepEqual([...events.keys()], [foreignId]);

  const slot = {
    id: 10n, workoutId: input.workoutId, scheduledAt: start, cancelledAt: null, session: null,
    googleCalendarEventId: null, googleCalendarSyncError: null, workout: { title: "Ноги", template: { minutes: 60 } }
  };
  prisma.scheduledWorkout = {
    findMany: async ({ where }) => where.workout.userId === userId && (!where.id || where.id.in.includes(slot.id)) ? [slot] : [],
    update: async ({ where, data }) => { assert.equal(where.id, slot.id); return Object.assign(slot, data); }
  };
  prisma.userProfile = { findUnique: async () => ({ preferredDurationMinutes: 45 }) };

  assert.equal((await syncScheduledWorkouts(userId, { ids: [slot.id], automatic: true })).created, 0);
  busy = [{ start: start.toISOString(), end: end.toISOString() }];
  const failedSync = await syncScheduledWorkouts(userId);
  assert.equal(failedSync.failures.length, 1);
  assert.equal(slot.googleCalendarEventId, null);
  assert.match(slot.googleCalendarSyncError, /занят/);
  busy = [];
  const manualReminder = await saveReminder(userId, input, eventId, true);
  assert.equal(manualReminder.scheduleId, null);
  assert.equal((await syncScheduledWorkouts(userId)).updated, 1);
  assert.equal(slot.googleCalendarEventId, eventId);
  assert.equal(slot.googleCalendarSyncError, null);
  assert.equal(events.get(eventId).extendedProperties.private.fitflowSchedule, String(slot.id));
  assert.equal((await syncScheduledWorkouts(userId)).unchanged, 1);
  assert.equal(events.size, 2);
  await assert.rejects(deleteReminder(userId, eventId), { status: 409 });
  assert.deepEqual(await setAutomaticSync(userId, true), { autoSync: true });
  slot.scheduledAt = new Date(start.getTime() + 15 * 60_000);
  assert.equal((await syncScheduledWorkouts(userId, { ids: [slot.id], automatic: true })).updated, 1);
  assert.equal(events.get(eventId).start.dateTime, slot.scheduledAt.toISOString());
  slot.cancelledAt = new Date();
  assert.equal((await syncScheduledWorkouts(userId, { ids: [slot.id], automatic: true })).removed, 1);
  assert.equal(slot.googleCalendarEventId, null);
  assert.deepEqual([...events.keys()], [foreignId]);
  slot.cancelledAt = null;
  // Re-enable a fresh upcoming slot under automatic mode.
  slot.id = 11n;
  assert.equal((await syncScheduledWorkouts(userId, { ids: [slot.id], automatic: true })).created, 1);
  assert.equal((await syncScheduledWorkouts(userId)).unchanged, 1);
  assert.deepEqual(await setAutomaticSync(userId, false), { autoSync: false });
});
