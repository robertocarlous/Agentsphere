function errorHandler(err, _req, res, _next) {
  // eslint-disable-next-line no-console
  console.error("[backend] error:", err);

  const status = err?.statusCode && Number.isInteger(err.statusCode) ? err.statusCode : 500;
  const message = err?.message ? err.message : "Internal server error";

  res.status(status).json({
    error: message,
  });
}

module.exports = { errorHandler };

