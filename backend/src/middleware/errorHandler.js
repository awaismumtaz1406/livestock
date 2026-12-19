export const notFoundHandler = (req, res) => {
  res.status(404).json({
    status: "error",
    message: "Route not found.",
  });
};

export const errorHandler = (err, _req, res, _next) => {
  if (!err.status || err.status >= 500) console.error(err.name, err.code || "Request failed");
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status <= 599 ? err.status : 500;
  const messages = {
    413: "Request body too large.",
    415: "Use uncompressed JSON.",
  };

  res.status(status).json({
    status: "error",
    message:
      status >= 500 ? "Service unavailable. Try again shortly." : messages[status] || (err.type === "entity.parse.failed" ? "Malformed JSON." : err.message),
  });
};
