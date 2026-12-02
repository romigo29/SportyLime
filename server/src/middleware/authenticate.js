import { entityId, httpError } from "../lib/http.js";
import { prisma } from "../lib/prisma.js";
import { verifyToken } from "../modules/auth/auth.tokens.js";

function readBearerToken(header) {
  const [scheme, token] = (header ?? "").split(" ");
  return scheme === "Bearer" && token ? token : null;
}

export function authenticate(purpose = "access") {
  return (req, res, next) => {
    try {
      const token = readBearerToken(req.get("authorization"));
      if (!token) {
        return res.status(401).json({ error: "Требуется авторизация" });
      }

      req.auth = verifyToken(token, purpose);
      return next();
    } catch {
      return res.status(401).json({ error: "Сессия истекла. Войдите снова" });
    }
  };
}

export async function requireActiveUser(req, res, next) {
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
}
