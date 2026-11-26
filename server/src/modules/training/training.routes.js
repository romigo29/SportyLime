import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { endpoint, entityId, httpError, validate } from "../../lib/http.js";
import { authenticate } from "../../middleware/authenticate.js";
import { email, profileSetupSchema, registerSchema } from "../auth/auth.schemas.js";
import { adminRouter } from "../admin/admin.routes.js";
import { getCatalog } from "./catalog.js";
import { getProfile, saveProfile } from "./profile.js";
import { adoptRecommendation, recommendations } from "./recommendations.js";
import { archiveGoal, getDashboard, getGoals, getProgress, history, saveGoal, saveMeasurement } from "./progress.js";
import {
  cancelSession, changeSchedule, createSchedule, finishSession, getSession,
  listSchedule, listWorkouts, saveWorkout, startSession
} from "./workouts.js";
import { goalSchema, periodSchema, progressSchema, rescheduleSchema, scheduleSchema, sessionSchema, workoutSchema } from "./training.schemas.js";

export const trainingRouter = Router();

trainingRouter.use(authenticate(), async (req, res, next) => {
  try {
    req.userId = entityId(req.auth.sub);
    const user = await prisma.user.findFirst({
      where: { id: req.userId, status: "active", deletedAt: null, role: { in: ["client", "admin"] } },
      select: { role: true }
    });
    if (!user) throw httpError(403, "Аккаунт недоступен");
    req.userRole = user.role;
    next();
  } catch (error) {
    next(error);
  }
});

const profileSchema = profileSetupSchema.extend({
  firstName: registerSchema.shape.firstName,
  lastName: z.string().trim().max(100, "Фамилия слишком длинная"),
  email
});
const paramId = (req) => entityId(req.params.id);
const period = (req) => validate(periodSchema, req.query);
const body = (schema, req) => validate(schema, req.body);

trainingRouter.get("/catalog", endpoint(getCatalog));
trainingRouter.get("/profile", endpoint((req) => getProfile(req.userId)));
trainingRouter.put("/profile", endpoint((req) => saveProfile(req.userId, body(profileSchema, req))));
trainingRouter.get("/dashboard", endpoint((req) => getDashboard(req.userId, period(req))));

trainingRouter.get("/recommendations", endpoint((req) => recommendations(req.userId)));
trainingRouter.post("/recommendations/:key", endpoint((req) => adoptRecommendation(req.userId, req.params.key), 201));
trainingRouter.get("/workouts", endpoint((req) => listWorkouts(req.userId)));
trainingRouter.post("/workouts", endpoint((req) => saveWorkout(req.userId, body(workoutSchema, req)), 201));
trainingRouter.put("/workouts/:id", endpoint((req) => saveWorkout(req.userId, body(workoutSchema, req), paramId(req))));

trainingRouter.get("/schedule", endpoint((req) => listSchedule(req.userId, period(req))));
trainingRouter.post("/schedule", endpoint((req) => createSchedule(req.userId, body(scheduleSchema, req)), 201));
trainingRouter.patch("/schedule/:id", endpoint((req) => changeSchedule(req.userId, paramId(req), body(rescheduleSchema, req))));
trainingRouter.delete("/schedule/:id", endpoint((req) => changeSchedule(req.userId, paramId(req), { cancelledAt: new Date() })));
trainingRouter.post("/schedule/:id/start", endpoint((req) => startSession(req.userId, paramId(req))));

trainingRouter.get("/sessions/:id", endpoint((req) => getSession(req.userId, paramId(req))));
trainingRouter.post("/sessions/:id/finish", endpoint((req) => finishSession(req.userId, paramId(req), body(sessionSchema, req))));
trainingRouter.post("/sessions/:id/cancel", endpoint((req) => cancelSession(req.userId, paramId(req))));
trainingRouter.get("/history", endpoint((req) => history(req.userId, period(req))));

trainingRouter.get("/goals", endpoint((req) => getGoals(req.userId, period(req))));
trainingRouter.post("/goals", endpoint((req) => saveGoal(req.userId, body(goalSchema, req)), 201));
trainingRouter.put("/goals/:id", endpoint((req) => saveGoal(req.userId, body(goalSchema, req), paramId(req))));
trainingRouter.delete("/goals/:id", endpoint((req) => archiveGoal(req.userId, paramId(req))));
trainingRouter.get("/progress", endpoint((req) => getProgress(req.userId, period(req))));
trainingRouter.post("/progress", endpoint((req) => saveMeasurement(req.userId, body(progressSchema, req)), 201));

trainingRouter.use("/admin", (req, res, next) => {
  next(req.userRole === "admin" ? undefined : httpError(403, "Раздел доступен только администратору"));
}, adminRouter);
