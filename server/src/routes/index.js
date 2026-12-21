import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { googleCalendarRouter } from "../modules/google-calendar/google-calendar.routes.js";
import { trainingRouter } from "../modules/training/training.routes.js";

export const apiRouter = Router();

apiRouter.use("/auth", authRouter);

apiRouter.get("/health", async (req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: "ok",
      service: "fitness-course-api",
      database: "connected"
    });
  } catch (error) {
    next(error);
  }
});

apiRouter.use("/google-calendar", googleCalendarRouter);
apiRouter.use(trainingRouter);

