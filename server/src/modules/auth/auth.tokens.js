import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";

const ACCESS_EXPIRES_IN = "12h";
const ONBOARDING_EXPIRES_IN = "2h";

function sign(user, purpose, expiresIn) {
  return jwt.sign(
    { sub: user.id.toString(), purpose, role: user.role },
    env.JWT_SECRET,
    { expiresIn, issuer: "sportylime-api", audience: "sportylime-client" }
  );
}

export function createAccessToken(user) {
  return sign(user, "access", ACCESS_EXPIRES_IN);
}

export function createOnboardingToken(user) {
  return sign(user, "onboarding", ONBOARDING_EXPIRES_IN);
}

export function verifyToken(token, expectedPurpose) {
  const payload = jwt.verify(token, env.JWT_SECRET, {
    issuer: "sportylime-api",
    audience: "sportylime-client"
  });

  if (payload.purpose !== expectedPurpose) {
    const error = new Error("Недопустимый тип токена");
    error.status = 401;
    throw error;
  }

  return payload;
}
