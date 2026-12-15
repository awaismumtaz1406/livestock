export const notFoundHandler = (req, res) => {
  res.status(404).json({
    status: "error",
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
};

export const errorHandler = (err, _req, res, _next) => {
  if (!err.status || err.status >= 500) console.error(err.name, err.code || "Request failed");
  const status = Number.isInteger(err.status) ? err.status : 500;

  res.status(status).json({
    status: "error",
    message:
      status === 500 ? "Internal server error" : err.message,
  });
};
