const maxId = 9223372036854775807n;

export function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

export function entityId(value) {
  if (typeof value !== "string" || !/^[1-9]\d{0,18}$/.test(value) || BigInt(value) > maxId) {
    throw httpError(400, "Некорректный идентификатор");
  }
  return BigInt(value);
}

export function validate(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue.path.map((part) => typeof part === "number" ? part + 1 : part).join(" → ");
    throw httpError(400, issue.message === "Invalid input" ? `Проверьте поле ${path}` : issue.message);
  }
  return result.data;
}

export function endpoint(handler, status = 200) {
  return async (req, res, next) => {
    try {
      const result = await handler(req);
      res.status(status).json(result);
    } catch (error) {
      next(error);
    }
  };
}
