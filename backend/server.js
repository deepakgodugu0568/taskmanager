require("dotenv").config({ path: require("path").join(__dirname, ".env") });

const { connectDatabase } = require("./config/db");
const app = require("./app");
const { startReminderScheduler } = require("./utils/reminderScheduler");
const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDatabase();
    app.listen(PORT, () => {
      console.log(`TaskFlow backend listening on http://localhost:${PORT}`);
      if (!process.env.VERCEL) {
        startReminderScheduler();
      }
    });
  } catch (error) {
    console.error("Server startup stopped:", error.message);
    process.exitCode = 1;
  }
}

startServer();
