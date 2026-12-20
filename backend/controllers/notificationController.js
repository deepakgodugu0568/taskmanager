const User = require("../models/User");
const { getVapidPublicKey, isPushConfigured } = require("../utils/pushNotifications");

function getPublicKey(req, res, next) {
  try {
    res.status(200).json({
      success: true,
      message: "Push notification key retrieved.",
      data: { publicKey: getVapidPublicKey() },
    });
  } catch (error) {
    next(error);
  }
}

async function saveSubscription(req, res, next) {
  try {
    if (!isPushConfigured()) {
      return res.status(503).json({
        success: false,
        message: "Push reminders are not configured on the server.",
      });
    }

    const { endpoint, keys, expirationTime } = req.body;
    const subscription = {
      endpoint,
      keys: { p256dh: keys.p256dh, auth: keys.auth },
      expirationTime: expirationTime ? new Date(expirationTime) : null,
    };

    await User.updateMany(
      { _id: { $ne: req.user._id }, "pushSubscriptions.endpoint": endpoint },
      { $pull: { pushSubscriptions: { endpoint } } }
    );

    const user = await User.findById(req.user._id).select("+pushSubscriptions");
    user.pushSubscriptions.pull({ endpoint });
    user.pushSubscriptions.push(subscription);
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Due-date reminders enabled for this device.",
      data: null,
    });
  } catch (error) {
    return next(error);
  }
}

async function removeSubscription(req, res, next) {
  try {
    await User.updateOne(
      { _id: req.user._id },
      { $pull: { pushSubscriptions: { endpoint: req.body.endpoint } } }
    );

    return res.status(200).json({
      success: true,
      message: "Due-date reminders disabled for this device.",
      data: null,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getPublicKey, saveSubscription, removeSubscription };
