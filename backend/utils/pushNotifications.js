const webPush = require("web-push");

function isPushConfigured() {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function getVapidPublicKey() {
  if (!isPushConfigured()) {
    const error = new Error("Push reminders are not configured. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.");
    error.statusCode = 503;
    throw error;
  }
  return process.env.VAPID_PUBLIC_KEY;
}

function sendTaskReminder(subscription, task) {
  if (!isPushConfigured()) {
    throw new Error("Push reminders are not configured.");
  }

  webPush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:admin@example.com",
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );

  return webPush.sendNotification(
    subscription,
    JSON.stringify({
      title: "Assignment due in about 1 hour",
      body: `${task.title} is due soon.`,
      url: "/tasks.html",
      tag: `taskflow-due-${task._id}`,
    }),
    { TTL: 3600 }
  );
}

module.exports = { getVapidPublicKey, isPushConfigured, sendTaskReminder };
