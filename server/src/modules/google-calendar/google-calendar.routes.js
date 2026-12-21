import { Router } from "express";
import { z } from "zod";
import { endpoint, validate } from "../../lib/http.js";
import { prisma } from "../../lib/prisma.js";
import { authenticate, requireActiveUser } from "../../middleware/authenticate.js";
import { id } from "../training/training.schemas.js";
import {
  availability, connect, connectionUrl, deleteReminder, disconnect, googleCalendarConfigured, saveReminder,
  setAutomaticSync, syncScheduledWorkouts
} from "./google-calendar.js";

const dateTime = z.iso.datetime({ offset: true, error: "Укажите дату и время" }).transform((value) => new Date(value));
const range = z.object({ from: dateTime, to: dateTime }).refine(
  ({ from, to }) => to > from && to - from <= 26 * 60 * 60_000, "Укажите интервал одного дня"
);
const eventId = z.string().regex(/^[0-9a-f]{32}$/, "Некорректный идентификатор напоминания");
const input = z.object({
  workoutId: id,
  start: dateTime,
  durationMinutes: z.number().int().min(15).max(240),
  reminderMinutes: z.number().int().min(0).max(120)
});
const authorization = z.object({ code: z.string().min(1).max(2048), state: z.string().min(1).max(1024) });

export const googleCalendarRouter = Router();
googleCalendarRouter.use(authenticate(), requireActiveUser, (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
googleCalendarRouter.get("/connection", endpoint(async (req) => {
  const connection = googleCalendarConfigured && await prisma.googleCalendarConnection.findUnique({
    where: { userId: req.userId }, select: { autoSync: true }
  });
  return { configured: googleCalendarConfigured, connected: Boolean(connection), autoSync: Boolean(connection?.autoSync) };
}));
googleCalendarRouter.post("/authorize", endpoint((req) => connectionUrl(req.userId)));
googleCalendarRouter.post("/connection", endpoint((req) => connect(req.userId, validate(authorization, req.body))));
googleCalendarRouter.delete("/connection", endpoint((req) => disconnect(req.userId)));
googleCalendarRouter.post("/sync", endpoint((req) => syncScheduledWorkouts(req.userId)));
googleCalendarRouter.patch("/sync/settings", endpoint((req) => setAutomaticSync(req.userId,
  validate(z.object({ autoSync: z.boolean() }), req.body).autoSync)));
googleCalendarRouter.get("/availability", endpoint((req) => availability(req.userId, validate(range, req.query))));
googleCalendarRouter.post("/reminders", endpoint((req) => {
  const { requestId, ...reminder } = validate(input.extend({ requestId: eventId }), req.body);
  return saveReminder(req.userId, reminder, requestId, true);
}, 201));
googleCalendarRouter.patch("/reminders/:id", endpoint((req) => (
  saveReminder(req.userId, validate(input, req.body), validate(eventId, req.params.id), false)
)));
googleCalendarRouter.delete("/reminders/:id", endpoint((req) => deleteReminder(req.userId, validate(eventId, req.params.id))));
