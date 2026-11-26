export function notFoundHandler(req, res) {
  res.status(404).json({
    error: "Маршрут не найден",
    path: req.originalUrl
  });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  if (error.code === "P2002") {
    return res.status(409).json({ error: "Запись с такими данными уже существует" });
  }
  if (error.code === "P2025") {
    return res.status(404).json({ error: "Запись не найдена" });
  }
  if (!error.status || error.status >= 500) console.error(error);
  return res.status(error.status ?? 500).json({
    error: error.status && error.status < 500 ? error.message : "Внутренняя ошибка сервера"
  });
}

