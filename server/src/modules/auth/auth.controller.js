import { profileSetupSchema, loginSchema, registerSchema } from "./auth.schemas.js";
import { validate } from "../../lib/http.js";
import { z } from "zod";
import {
  completeUserProfile,
  getCurrentUser,
  loginUser,
  registerUser
} from "./auth.service.js";

const onboardingSchema = profileSetupSchema.extend({
  weightKg: z.number().positive().max(700).nullable().optional()
});

export async function register(req, res, next) {
  try {
    const result = await registerUser(validate(registerSchema, req.body));
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

export async function setupProfile(req, res, next) {
  try {
    const result = await completeUserProfile(
      req.auth.sub,
      validate(onboardingSchema, req.body)
    );
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    return res.json(await loginUser(validate(loginSchema, req.body)));
  } catch (error) {
    return next(error);
  }
}

export async function me(req, res, next) {
  try {
    return res.json({ user: await getCurrentUser(req.auth.sub) });
  } catch (error) {
    return next(error);
  }
}
