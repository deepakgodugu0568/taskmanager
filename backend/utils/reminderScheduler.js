const Task = require("../models/Task");
const User = require("../models/User");
const { isPushConfigured, sendTaskReminder } = require("./pushNotifications");

const MINUTE_MS = 60 * 1000;
const REMINDER_INTERVAL_MS = MINUTE_MS;
const CLAIM_LEASE_MS = 5 * MINUTE_MS;
let scheduler;

function getReminderWindow(now) {
  return {
    start: new Date(now.getTime() + 58 * MINUTE_MS),
    end: new Date(now.getTime() + 61 * MINUTE_MS),
  };
}

async function deliverDueReminders(now = new Date()) {
  if (!isPushConfigured()) {
    return { examined: 0, sent: 0 };
  }

  const { start, end } = getReminderWindow(now);
  const tasks = await Task.find({
    status: { $in: ["Pending", "In Progress"] },
    dueDate: { $gt: start, $lte: end },
    reminderSentForDueDate: null,
  })
    .select("+reminderSentForDueDate +reminderClaimedForDueDate +reminderClaimedAt")
    .populate({ path: "user", select: "+pushSubscriptions" });

  let sent = 0;
  for (const task of tasks) {
    const subscriptions = task.user && task.user.pushSubscriptions;
    if (!subscriptions || subscriptions.length === 0) continue;

    const staleClaimBefore = new Date(now.getTime() - CLAIM_LEASE_MS);
    const claimedTask = await Task.findOneAndUpdate(
      {
        _id: task._id,
        dueDate: task.dueDate,
        status: { $in: ["Pending", "In Progress"] },
        reminderSentForDueDate: null,
        $or: [
          { reminderClaimedAt: null },
          { reminderClaimedAt: { $lt: staleClaimBefore } },
        ],
      },
      {
        $set: {
          reminderClaimedForDueDate: task.dueDate,
          reminderClaimedAt: now,
        },
      },
      { new: true }
    );
    if (!claimedTask) continue;

    const deliveries = await Promise.allSettled(
      subscriptions.map((subscription) =>
        sendTaskReminder(subscription.toObject(), task)
      )
    );
    const expiredEndpoints = [];
    let deliverySucceeded = false;

    deliveries.forEach((delivery, index) => {
      if (delivery.status === "fulfilled") {
        deliverySucceeded = true;
        return;
      }

      const error = delivery.reason;
      if (error.statusCode === 404 || error.statusCode === 410) {
        expiredEndpoints.push(subscriptions[index].endpoint);
      } else {
        console.error(`Push reminder delivery failed for task ${task._id}:`, error.message);
      }
    });

    if (expiredEndpoints.length) {
      await User.updateOne(
        { _id: task.user._id },
        { $pull: { pushSubscriptions: { endpoint: { $in: expiredEndpoints } } } }
      );
    }

    if (deliverySucceeded) {
      await Task.updateOne(
        { _id: task._id, reminderClaimedForDueDate: task.dueDate },
        {
          $set: { reminderSentForDueDate: task.dueDate },
          $unset: { reminderClaimedForDueDate: 1, reminderClaimedAt: 1 },
        }
      );
      sent += 1;
    } else {
      await Task.updateOne(
        { _id: task._id, reminderClaimedForDueDate: task.dueDate },
        { $unset: { reminderClaimedForDueDate: 1, reminderClaimedAt: 1 } }
      );
    }
  }

  return { examined: tasks.length, sent };
}

function startReminderScheduler() {
  if (scheduler || !isPushConfigured()) return scheduler;

  const run = () => {
    deliverDueReminders().catch((error) => {
      console.error("Due-date reminder check failed:", error.message);
    });
  };

  run();
  scheduler = setInterval(run, REMINDER_INTERVAL_MS);
  scheduler.unref();
  return scheduler;
}

module.exports = { deliverDueReminders, getReminderWindow, startReminderScheduler };
