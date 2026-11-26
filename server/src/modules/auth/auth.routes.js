import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { login, me, register, setupProfile } from "./auth.controller.js";

export const authRouter = Router();

authRouter.post("/register", register);
authRouter.post("/login", login);
authRouter.post("/profile", authenticate("onboarding"), setupProfile);
authRouter.get("/me", authenticate("access"), me);
