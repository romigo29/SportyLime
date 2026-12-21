import { Router } from "express";
import { endpoint, entityId, httpError, validate } from "../../lib/http.js";
import { authenticate, requireActiveUser } from "../../middleware/authenticate.js";
import { adminRouter } from "../admin/admin.routes.js";
import { equipmentRouter } from "../equipment/equipment.routes.js";
import { syncScheduleChange } from "../google-calendar/google-calendar.js";
import { getCatalog } from "./catalog.js";
import { getProfile, saveProfile } from "./profile.js";
import { adoptRecommendation, recommendations } from "./recommendations.js";
import { archiveGoal, getDashboard, getGoals, getProgress, history, listMeasurements, saveGoal, saveMeasurement } from "./progress.js";
import { changeSchedule, createSchedule, listSchedule } from "./schedule.js";
import { decideMuscleLoad, getWeeklyMuscleLoad } from "./muscle-load.js";
import { cancelSession, changeSessionExercise, deleteCompletedSession, finishSession, getSession, sessionMuscleLoad,
  startSession, startWorkoutNow } from "./sessions.js";
import { listWorkouts, recentExerciseSets, saveWorkout, saveWorkoutWeek } from "./workouts.js";
import {
  goalSchema, loadDecisionSchema, loadWeekSchema, periodSchema, profileSchema, progressSchema, rescheduleSchema, scheduleSchema, sessionExerciseChangeSchema, sessionSchema, weekPlanSchema, workoutSchema
} from "./training.schemas.js";

export const trainingRouter = Router();

trainingRouter.use(authenticate(), requireActiveUser);

const paramId = (req) => entityId(req.params.id);
const period = (req) => validate(periodSchema, req.query);
const body = (schema, req) => validate(schema, req.body);

trainingRouter.get("/catalog", endpoint(getCatalog));
trainingRouter.use("/equipment", equipmentRouter);
trainingRouter.get("/profile", endpoint((req) => getProfile(req.userId)));
trainingRouter.put("/profile", endpoint((req) => saveProfile(req.userId, body(profileSchema, req))));
trainingRouter.get("/dashboard", endpoint((req) => getDashboard(req.userId, period(req))));

trainingRouter.get("/recommendations", endpoint((req) => recommendations(req.userId)));
trainingRouter.post("/recommendations/:key", endpoint((req) => adoptRecommendation(req.userId, req.params.key), 201));
trainingRouter.get("/workouts", endpoint((req) => listWorkouts(req.userId)));
trainingRouter.get("/workouts/recent-sets", endpoint((req) => recentExerciseSets(req.userId)));
trainingRouter.get("/workouts/week", endpoint((req) => recommendations(req.userId, undefined, { forWeek: true })));
trainingRouter.post("/workouts/week", endpoint(async (req) => {
  const result = await saveWorkoutWeek(req.userId, body(weekPlanSchema, req).sessions);
  await syncScheduleChange(req.userId, result.map(({ id }) => id));
  return result;
}, 201));
trainingRouter.post("/workouts", endpoint((req) => saveWorkout(req.userId, body(workoutSchema, req)), 201));
trainingRouter.post("/workouts/:id/start", endpoint((req) => startWorkoutNow(req.userId, paramId(req))));
trainingRouter.put("/workouts/:id", endpoint((req) => saveWorkout(req.userId, body(workoutSchema, req), paramId(req))));

trainingRouter.get("/schedule", endpoint((req) => listSchedule(req.userId, period(req))));
async function syncScheduleResult(userId, result) {
  await syncScheduleChange(userId, [result.id]);
  return result;
}
trainingRouter.post("/schedule", endpoint(async (req) => syncScheduleResult(req.userId,
  await createSchedule(req.userId, body(scheduleSchema, req))), 201));
trainingRouter.patch("/schedule/:id", endpoint(async (req) => syncScheduleResult(req.userId,
  await changeSchedule(req.userId, paramId(req), body(rescheduleSchema, req)))));
trainingRouter.delete("/schedule/:id", endpoint(async (req) => syncScheduleResult(req.userId,
  await changeSchedule(req.userId, paramId(req), { cancelledAt: new Date() }))));
trainingRouter.post("/schedule/:id/start", endpoint((req) => startSession(req.userId, paramId(req))));

async function sessionForDisplay(userId, session) {
  if (session.status === "completed") return { ...session, muscleLoad: sessionMuscleLoad(session) };
  if (session.status !== "in_progress") return session;
  const previousSets = await recentExerciseSets(userId, {
    before: session.startedAt, exerciseIds: session.sessionExercises.map(({ exerciseId }) => exerciseId)
  });
  return { ...session, previousSets };
}
trainingRouter.get("/sessions/:id", endpoint(async (req) => sessionForDisplay(req.userId, await getSession(req.userId, paramId(req)))));
trainingRouter.delete("/sessions/:id", endpoint((req) => deleteCompletedSession(req.userId, paramId(req))));
trainingRouter.patch("/sessions/:id/exercises/:exerciseId", endpoint(async (req) => sessionForDisplay(req.userId,
  await changeSessionExercise(req.userId, paramId(req), entityId(req.params.exerciseId), body(sessionExerciseChangeSchema, req)))));
trainingRouter.post("/sessions/:id/finish", endpoint((req) => finishSession(req.userId, paramId(req), body(sessionSchema, req))));
trainingRouter.post("/sessions/:id/cancel", endpoint(async (req) => {
  const session = await cancelSession(req.userId, paramId(req));
  await syncScheduleChange(req.userId, [session.scheduledWorkoutId]);
  return session;
}));
trainingRouter.get("/history", endpoint((req) => history(req.userId, period(req))));
trainingRouter.get("/muscle-load/week", endpoint((req) => getWeeklyMuscleLoad(req.userId, validate(loadWeekSchema, req.query))));
trainingRouter.post("/muscle-load/decision", endpoint(async (req) => {
  const result = await decideMuscleLoad(req.userId, body(loadDecisionSchema, req));
  if (result.decision === "accepted") await syncScheduleChange(req.userId, [result.scheduleId]);
  return result;
}));

trainingRouter.get("/goals", endpoint((req) => getGoals(req.userId, period(req))));
trainingRouter.post("/goals", endpoint((req) => saveGoal(req.userId, body(goalSchema, req)), 201));
trainingRouter.put("/goals/:id", endpoint((req) => saveGoal(req.userId, body(goalSchema, req), paramId(req))));
trainingRouter.delete("/goals/:id", endpoint((req) => archiveGoal(req.userId, paramId(req))));
trainingRouter.get("/progress", endpoint((req) => getProgress(req.userId, period(req))));
trainingRouter.get("/progress/measurements", endpoint((req) => listMeasurements(req.userId, period(req))));
trainingRouter.post("/progress", endpoint((req) => saveMeasurement(req.userId, body(progressSchema, req)), 201));

trainingRouter.use("/admin", (req, res, next) => {
  next(req.userRole === "admin" ? undefined : httpError(403, "Раздел доступен только администратору"));
}, adminRouter);
