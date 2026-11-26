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
