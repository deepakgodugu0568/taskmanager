const fs = require("fs");
const fsPromises = require("fs/promises");
const path = require("path");
const os = require("os");

const logsDirectory = process.env.VERCEL
  ? path.join(os.tmpdir(), "taskflow", "logs")
  : path.join(__dirname, "..", "logs");
const activityLogFile = path.join(logsDirectory, "activity.log");

async function ensureLogsDirectory() {
  await fsPromises.mkdir(logsDirectory, { recursive: true });
}

async function logActivity(message) {
  try {
    await ensureLogsDirectory();
    const timestamp = new Date().toISOString();
    await fsPromises.appendFile(activityLogFile, `${timestamp} ${message}\n`, "utf8");
  } catch (error) {
    console.error("Could not write the activity log:", error.message);
  }
}

function requestLogger(req, res, next) {
  const startedAt = Date.now();

  res.on("finish", () => {
    const duration = Date.now() - startedAt;
    const safeUrl = req.originalUrl.split("?")[0];
    logActivity(`${req.method} ${safeUrl} ${res.statusCode} ${duration}ms`);
  });

  next();
}

function readActivityLog(callback) {
  fs.readFile(activityLogFile, "utf8", (error, content) => {
    if (error) {
      callback(error);
      return;
    }
    callback(null, content);
  });
}

module.exports = { logActivity, requestLogger, readActivityLog };
