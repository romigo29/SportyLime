import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { endpoint } from "../../lib/http.js";
import { getCatalog } from "../training/catalog.js";
import { login, me, register, setupProfile } from "./auth.controller.js";

export const authRouter = Router();

authRouter.post("/register", register);
authRouter.post("/login", login);
authRouter.post("/profile", authenticate("onboarding"), setupProfile);
authRouter.get("/catalog", authenticate("onboarding"), endpoint(getCatalog));
authRouter.get("/me", authenticate("access"), me);
