import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { httpError } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";

const clientId = env.GOOGLE_CALENDAR_CLIENT_ID;
const clientSecret = env.GOOGLE_CALENDAR_CLIENT_SECRET;
const key = /^[0-9a-f]{64}$/i.test(env.GOOGLE_CALENDAR_TOKEN_KEY ?? "")
  ? Buffer.from(env.GOOGLE_CALENDAR_TOKEN_KEY, "hex") : null;
const scopes = ["calendar.events.owned", "calendar.events.freebusy"]
  .map((scope) => "https://www.googleapis.com/auth/" + scope);
const redirectUri = () => new URL("/dashboard/calendar", env.CORS_ORIGIN).href;
const stateAudience = "google-calendar-connection";
const eventsPath = "/calendars/primary/events";

export const googleCalendarConfigured = Boolean(clientId && clientSecret && key);

function requireConfiguration() {
  if (!googleCalendarConfigured) throw httpError(409, "Google Календарь пока не настроен");
}

function signature(purpose, value) {
  return createHmac("sha256", key).update(purpose + ":" + value).digest("base64url");
}

function encrypt(token, userId) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(String(userId)));
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

function decrypt(token, userId) {
  const [iv, tag, ciphertext] = token.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(String(userId))).setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

async function googleFetch(url, options) {
  try {
    return await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
  } catch {
    throw httpError(424, "Google Календарь не отвечает. Повторите попытку");
  }
}

async function exchangeToken(params) {
  const response = await googleFetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...params })
  });
  const data = await response.json().catch(() => ({}));
  if (data.error === "invalid_grant") throw httpError(409, "Подключите Google Календарь заново");
  if (!response.ok || !data.access_token) throw httpError(424, "Не удалось получить доступ к Google Календарю");
  return data;
}

export function connectionUrl(userId) {
  requireConfiguration();
  const state = jwt.sign({}, key, {
    algorithm: "HS256", subject: String(userId), audience: stateAudience, expiresIn: "10m",
    jwtid: randomBytes(16).toString("hex")
  });
  const challenge = createHash("sha256").update(signature("pkce", state)).digest("base64url");
  const params = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri(), response_type: "code",
    access_type: "offline", prompt: "consent", scope: scopes.join(" "), state,
    code_challenge: challenge, code_challenge_method: "S256"
  });
  return { url: "https://accounts.google.com/o/oauth2/v2/auth?" + params };
}

export async function connect(userId, { code, state }) {
  requireConfiguration();
  try {
    jwt.verify(state, key, { algorithms: ["HS256"], audience: stateAudience, subject: String(userId) });
  } catch {
    throw httpError(400, "Запрос подключения истёк. Начните подключение заново");
  }
  const data = await exchangeToken({
    code, redirect_uri: redirectUri(), grant_type: "authorization_code", code_verifier: signature("pkce", state)
  });
  if (!data.refresh_token || !scopes.every((scope) => data.scope?.split(" ").includes(scope))) {
    throw httpError(400, "Подключите календарь заново и разрешите доступ к событиям и занятости");
  }
  const refreshToken = encrypt(data.refresh_token, userId);
  await prisma.googleCalendarConnection.upsert({
    where: { userId }, create: { userId, refreshToken }, update: { refreshToken, autoSync: false }
  });
  return { connected: true };
}

export async function disconnect(userId) {
  await prisma.googleCalendarConnection.deleteMany({ where: { userId } });
  return { connected: false };
}

async function calendar(userId) {
  requireConfiguration();
  const connection = await prisma.googleCalendarConnection.findUnique({ where: { userId } });
  if (!connection) throw httpError(409, "Сначала подключите Google Календарь");
  const refreshToken = decrypt(connection.refreshToken, userId);
  const { access_token: token } = await exchangeToken({ grant_type: "refresh_token", refresh_token: refreshToken });
  return async (path, { method = "GET", body, etag, allowMissing = false, allowConflict = false } = {}) => {
    const response = await googleFetch("https://www.googleapis.com/calendar/v3" + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        ...(body && { "Content-Type": "application/json" }),
        ...(etag && { "If-Match": etag })
      },
      body: body && JSON.stringify(body)
    });
    if (response.status === 401) throw httpError(409, "Подключите Google Календарь заново");
    if ([404, 410].includes(response.status)) {
      if (allowMissing) return null;
      throw httpError(404, "Событие не найдено");
    }
    if (response.status === 409 && allowConflict) return null;
    if (response.status === 412) throw httpError(409, "Событие изменилось в Google Календаре. Обновите список");
    if (!response.ok) throw httpError(424, "Google Календарь не смог выполнить запрос");
    return response.status === 204 ? null : response.json();
  };
}

const eventOwner = (userId) => signature("event-owner", userId);
const eventPath = (eventId) => eventsPath + "/" + encodeURIComponent(eventId);
const hasOwner = (event, owner) => event?.status !== "cancelled" && event?.extendedProperties?.private?.fitflowOwner === owner;

function reminder(event) {
  return {
    id: event.id, title: event.summary, start: event.start.dateTime, end: event.end.dateTime,
    workoutId: event.extendedProperties.private.fitflowWorkout,
    scheduleId: event.extendedProperties.private.fitflowSchedule ?? null,
    reminderMinutes: event.reminders?.overrides?.find((item) => item.method === "popup")?.minutes ?? 15
  };
}

async function readAvailability(request, owner, from, to) {
  const bounds = { timeMin: from.toISOString(), timeMax: to.toISOString() };
  const [result, reminders] = await Promise.all([
    request("/freeBusy", { method: "POST", body: { ...bounds, items: [{ id: "primary" }] } }),
    (async () => {
      const events = [];
      const params = new URLSearchParams({
        ...bounds, singleEvents: "true", privateExtendedProperty: "fitflowOwner=" + owner
      });
      do {
        const page = await request(eventsPath + "?" + params);
        events.push(...(page.items ?? []).filter((event) => hasOwner(event, owner) && event.start?.dateTime && event.end?.dateTime));
        if (!page.nextPageToken) return events.map(reminder);
        params.set("pageToken", page.nextPageToken);
      } while (true);
    })()
  ]);
  const primary = result.calendars?.primary;
  if (!Array.isArray(primary?.busy) || primary.errors?.length) {
    throw httpError(424, "Не удалось проверить занятость в основном Google Календаре");
  }
  return { busy: primary.busy, reminders };
}

export async function availability(userId, { from, to }) {
  return readAvailability(await calendar(userId), eventOwner(userId), from, to);
}

async function ownedEvent(request, owner, eventId, allowMissing = false) {
  const event = await request(eventPath(eventId), { allowMissing });
  if (allowMissing && (!event || event.status === "cancelled")) return null;
  if (!hasOwner(event, owner)) throw httpError(404, "Напоминание не найдено");
  return event;
}

export async function saveReminder(userId, { workoutId, start, durationMinutes, reminderMinutes }, eventId, create) {
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  if (start.getTime() <= Date.now()) throw httpError(400, "Выберите время в будущем");
  const workout = await prisma.workout.findFirst({ where: { id: workoutId, userId, status: "active" }, select: { title: true } });
  if (!workout) throw httpError(404, "Тренировка не найдена");
  const request = await calendar(userId);
  const owner = eventOwner(userId);
  const current = create ? null : await ownedEvent(request, owner, eventId);
  if (current?.extendedProperties?.private?.fitflowSchedule) throw httpError(409, "Измените синхронизированное занятие в календаре тренировок");
  const { busy, reminders } = await readAvailability(request, owner, start, end);
  const existing = create && reminders.find((item) => item.id === eventId);
  if (existing) return existing;
  if (start.getTime() - reminderMinutes * 60_000 <= Date.now()) {
    throw httpError(400, "Выберите время, чтобы уведомление сработало в будущем");
  }
  const occupied = [...busy, ...reminders.filter((item) => item.id !== eventId)];
  if (occupied.some((item) => Date.parse(item.start) < end.getTime() && Date.parse(item.end) > start.getTime())) {
    throw httpError(409, "Это время уже занято. Обновите список и выберите другой интервал");
  }
  const body = {
    summary: "Тренировка: " + workout.title,
    start: { dateTime: start.toISOString() },
    end: { dateTime: end.toISOString() },
    // FitFlow checks its reminders separately so a move can overlap the event's previous time.
    transparency: "transparent",
    visibility: "private",
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: reminderMinutes }] },
    extendedProperties: { private: { fitflowOwner: owner, fitflowWorkout: String(workoutId) } }
  };
  const result = create
    ? await request(eventsPath, { method: "POST", body: { ...body, id: eventId }, allowConflict: true })
    : await request(eventPath(eventId), { method: "PATCH", body, etag: current.etag });
  return reminder(result ?? await ownedEvent(request, owner, eventId));
}

export async function deleteReminder(userId, eventId) {
  const request = await calendar(userId);
  const event = await ownedEvent(request, eventOwner(userId), eventId, true);
  if (event?.extendedProperties?.private?.fitflowSchedule) throw httpError(409, "Отмените синхронизированное занятие в календаре тренировок");
  if (event) await request(eventPath(eventId), { method: "DELETE", etag: event.etag, allowMissing: true });
  return { deleted: true };
}

const syncQueues = new Map();
const scheduledEventId = (userId, id) => createHmac("sha256", key).update(`schedule:${userId}:${id}`).digest("hex").slice(0, 32);

function queueSync(userId, task) {
  const previous = syncQueues.get(userId) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(task);
  syncQueues.set(userId, next);
  return next.finally(() => { if (syncQueues.get(userId) === next) syncQueues.delete(userId); });
}

export async function setAutomaticSync(userId, enabled) {
  requireConfiguration();
  const updated = await prisma.googleCalendarConnection.updateMany({ where: { userId }, data: { autoSync: enabled } });
  if (!updated.count) throw httpError(409, "Сначала подключите Google Календарь");
  return { autoSync: enabled };
}

async function syncOneSchedule(request, owner, userId, item, preferredMinutes) {
  const scheduleId = String(item.id);
  const eventId = item.googleCalendarEventId ?? scheduledEventId(userId, item.id);
  const cancelled = Boolean(item.cancelledAt || item.session?.status === "cancelled");
  const upcoming = !item.session && item.scheduledAt > new Date();
  const saveState = (data) => prisma.scheduledWorkout.update({ where: { id: item.id }, data });
  let current = await ownedEvent(request, owner, eventId, true);
  const isLinked = current?.extendedProperties?.private?.fitflowSchedule === scheduleId;
  const isReservedReminder = current && item.googleCalendarEventId === current.id &&
    !current.extendedProperties.private.fitflowSchedule && current.extendedProperties.private.fitflowWorkout === String(item.workoutId);
  if (current && !isLinked && !isReservedReminder) {
    throw httpError(409, "Связанное событие принадлежит другому занятию");
  }

  if (cancelled || (!upcoming && !item.session)) {
    if (isLinked) await request(eventPath(current.id), { method: "DELETE", etag: current.etag, allowMissing: true });
    await saveState({ googleCalendarEventId: null, googleCalendarSyncError: null });
    return isLinked ? "removed" : "unchanged";
  }
  if (!upcoming) return "unchanged";

  const start = item.scheduledAt;
  const duration = item.workout.template?.minutes ?? preferredMinutes ?? 45;
  const end = new Date(start.getTime() + duration * 60_000);
  const { busy, reminders } = await readAvailability(request, owner, start, end);
  if (!current) {
    const match = reminders.find((entry) => entry.scheduleId === scheduleId) ??
      reminders.find((entry) => !entry.scheduleId && entry.workoutId === String(item.workoutId) && Date.parse(entry.start) === start.getTime());
    if (match) current = await ownedEvent(request, owner, match.id);
    if (current?.extendedProperties?.private?.fitflowSchedule && current.extendedProperties.private.fitflowSchedule !== scheduleId) {
      throw httpError(409, "Напоминание уже связано с другим занятием");
    }
  }
  const occupied = [...busy, ...reminders.filter((entry) => entry.id !== current?.id)];
  if (occupied.some((entry) => Date.parse(entry.start) < end.getTime() && Date.parse(entry.end) > start.getTime())) {
    throw httpError(409, "В это время Google Календарь занят");
  }
  const reminderMinutes = current ? reminder(current).reminderMinutes : Math.max(0, Math.min(15, Math.floor((start.getTime() - Date.now()) / 60_000)));
  const body = {
    summary: "Тренировка: " + item.workout.title,
    start: { dateTime: start.toISOString() }, end: { dateTime: end.toISOString() },
    transparency: "transparent", visibility: "private",
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: reminderMinutes }] },
    extendedProperties: { private: { fitflowOwner: owner, fitflowWorkout: String(item.workoutId), fitflowSchedule: scheduleId } }
  };
  if (current && current.summary === body.summary && Date.parse(current.start?.dateTime) === start.getTime() &&
      Date.parse(current.end?.dateTime) === end.getTime() && current.extendedProperties.private.fitflowSchedule === scheduleId &&
      current.extendedProperties.private.fitflowWorkout === String(item.workoutId)) {
    await saveState({ googleCalendarEventId: current.id, googleCalendarSyncError: null });
    return "unchanged";
  }
  // Reserve the ID before the network write so a retry can find the same event.
  let id = current?.id ?? eventId;
  await saveState({ googleCalendarEventId: id, googleCalendarSyncError: "Ожидает синхронизации" });
  if (current) {
    await request(eventPath(id), { method: "PATCH", body, etag: current.etag });
  } else {
    let result = await request(eventsPath, { method: "POST", body: { ...body, id }, allowConflict: true });
    if (!result) {
      result = await ownedEvent(request, owner, id, true);
      if (result && result.extendedProperties.private.fitflowSchedule !== scheduleId) throw httpError(409, "Идентификатор события уже занят");
      if (!result) {
        // A previously deleted Google event may leave an ID tombstone.
        id = randomBytes(16).toString("hex");
        await saveState({ googleCalendarEventId: id });
        await request(eventsPath, { method: "POST", body: { ...body, id } });
      }
    }
  }
  await saveState({ googleCalendarEventId: id, googleCalendarSyncError: null });
  return current ? "updated" : "created";
}

export function syncScheduledWorkouts(userId, { ids, automatic = false } = {}) {
  return queueSync(userId, async () => {
    const summary = { created: 0, updated: 0, unchanged: 0, removed: 0, failures: [] };
    if (automatic && !googleCalendarConfigured) return summary;
    requireConfiguration();
    const connection = await prisma.googleCalendarConnection.findUnique({ where: { userId } });
    if (automatic && !connection) return summary;
    if (!connection) throw httpError(409, "Сначала подключите Google Календарь");
    const now = new Date();
    const items = await prisma.scheduledWorkout.findMany({
      where: { workout: { userId }, ...(ids ? { id: { in: ids } } : { OR: [
        { scheduledAt: { gt: now }, cancelledAt: null, session: null },
        { googleCalendarEventId: { not: null }, OR: [{ cancelledAt: { not: null } }, { session: { status: "cancelled" } }, { googleCalendarSyncError: { not: null } }] }
      ] }) },
      include: { workout: { select: { title: true, template: { select: { minutes: true } } } }, session: { select: { status: true } } },
      orderBy: { scheduledAt: "asc" }
    });
    const targets = automatic && !connection.autoSync ? items.filter((item) => item.googleCalendarEventId) : items;
    if (!targets.length) return summary;
    const profile = await prisma.userProfile.findUnique({ where: { userId }, select: { preferredDurationMinutes: true } });
    let request;
    try {
      request = await calendar(userId);
    } catch (error) {
      const message = error.status ? error.message : "Не удалось подключиться к Google Календарю";
      await prisma.scheduledWorkout.updateMany({ where: { id: { in: targets.map((item) => item.id) } }, data: { googleCalendarSyncError: message } });
      summary.failures = targets.map((item) => ({ id: item.id, title: item.workout.title, message }));
      return summary;
    }
    const owner = eventOwner(userId);
    for (let index = 0; index < targets.length; index++) {
      const item = targets[index];
      try {
        summary[await syncOneSchedule(request, owner, userId, item, profile?.preferredDurationMinutes)]++;
      } catch (error) {
        const message = error.status ? error.message : "Не удалось синхронизировать занятие";
        await prisma.scheduledWorkout.update({ where: { id: item.id }, data: { googleCalendarSyncError: message } });
        summary.failures.push({ id: item.id, title: item.workout.title, message });
        if (error.status === 424 && index + 1 < targets.length) {
          const remaining = targets.slice(index + 1);
          const pending = "Google Календарь недоступен. Повторите синхронизацию";
          await prisma.scheduledWorkout.updateMany({ where: { id: { in: remaining.map((entry) => entry.id) } }, data: { googleCalendarSyncError: pending } });
          summary.failures.push(...remaining.map((entry) => ({ id: entry.id, title: entry.workout.title, message: pending })));
          break;
        }
      }
    }
    return summary;
  });
}

export async function syncScheduleChange(userId, ids) {
  try {
    await syncScheduledWorkouts(userId, { ids, automatic: true });
  } catch (error) {
    // The training calendar remains authoritative even when Google is unavailable.
    console.warn("Google Calendar sync:", error.status ? error.message : "Не удалось синхронизировать занятие");
    if (ids.length) await prisma.scheduledWorkout.updateMany({
      where: { id: { in: ids }, workout: { userId }, googleCalendarEventId: { not: null } },
      data: { googleCalendarSyncError: "Google Календарь недоступен. Повторите синхронизацию" }
    }).catch(() => {});
  }
}
