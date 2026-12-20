function notFoundMiddleware(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

function errorMiddleware(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let statusCode = error.statusCode || 500;
  let message = error.message || "An unexpected server error occurred.";

  if (error.name === "CastError") {
    statusCode = 400;
    message = "Invalid resource identifier.";
  }

  if (error.code === 11000) {
    statusCode = 409;
    message = "A record with that value already exists.";
  }

  if (error.name === "ValidationError") {
    statusCode = 400;
  }

  if (error.code === "LIMIT_FILE_SIZE") {
    statusCode = 400;
    message = "Attachment size cannot exceed 4 MB.";
  }

  res.status(statusCode).json({
    success: false,
    message,
  });
}

module.exports = { notFoundMiddleware, errorMiddleware };
