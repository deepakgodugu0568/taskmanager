const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const { rateLimit } = require("express-rate-limit");
const { connectDatabase } = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const taskRoutes = require("./routes/taskRoutes");
const userRoutes = require("./routes/userRoutes");
const adminRoutes = require("./routes/adminRoutes");
const { notFoundMiddleware, errorMiddleware } = require("./middleware/errorMiddleware");
const { requestLogger } = require("./utils/logger");
const { timingSafeEqual } = require("crypto");
const { deliverDueReminders } = require("./utils/reminderScheduler");
const { isPushConfigured } = require("./utils/pushNotifications");

const app = express();
app.set("trust proxy", 1);
const CLIENT_URL = process.env.CLIENT_URL || "http://127.0.0.1:5500";
const additionalOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// Middleware order is security, CORS, parsing, logging, limits, routes, and errors.
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      const allowedOrigins = new Set([
        CLIENT_URL,
        "http://localhost:5500",
        "http://127.0.0.1:5500",
        ...additionalOrigins,
      ]);
      callback(null, !origin || allowedOrigins.has(origin));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

app.get("/", (req, res) => {
  res.redirect(302, "/index.html");
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api", generalLimiter);

app.get("/api/health", async (req, res, next) => {
  try {
    await connectDatabase();
    res.status(200).json({
      success: true,
      message: "TaskFlow API is running",
      data: {
        environment: process.env.NODE_ENV || "development",
        database: "connected",
      },
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/cron/reminders", async (req, res, next) => {
  const cronSecret = process.env.CRON_SECRET;
  const authorization = req.get("authorization") || "";
  const expectedAuthorization = cronSecret ? `Bearer ${cronSecret}` : "";
  const received = Buffer.from(authorization);
  const expected = Buffer.from(expectedAuthorization);

  if (!cronSecret || received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return res.status(cronSecret ? 401 : 503).json({
      success: false,
      message: cronSecret ? "Unauthorized cron request." : "CRON_SECRET is not configured.",
    });
  }
  if (!isPushConfigured()) {
    return res.status(503).json({
      success: false,
      message: "Push reminders are not configured on the server.",
    });
  }

  try {
    await connectDatabase();
    const result = await deliverDueReminders();
    return res.status(200).json({
      success: true,
      message: "Due-date reminders checked.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
});

app.use("/api", async (req, res, next) => {
  try {
    await connectDatabase();
    next();
  } catch (error) {
    next(error);
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use(notFoundMiddleware);
app.use(errorMiddleware);

module.exports = app;
