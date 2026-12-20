const express = require("express");
const { body } = require("express-validator");
const authMiddleware = require("../middleware/authMiddleware");
const validationMiddleware = require("../middleware/validationMiddleware");
const { getProfile, updateProfile } = require("../controllers/userController");
const {
  getPublicKey,
  saveSubscription,
  removeSubscription,
} = require("../controllers/notificationController");

const router = express.Router();

router.use(authMiddleware);
router.get("/profile", getProfile);
router.get("/push-public-key", getPublicKey);
router.post(
  "/push-subscriptions",
  [
    body("endpoint").isURL({ protocols: ["https"], require_protocol: true }).withMessage("A valid push endpoint is required."),
    body("keys.p256dh").isString().isLength({ min: 1, max: 256 }).withMessage("A valid push key is required."),
    body("keys.auth").isString().isLength({ min: 1, max: 256 }).withMessage("A valid push authentication key is required."),
    body("expirationTime").optional({ nullable: true }).isInt({ min: 0 }).withMessage("Push subscription expiration is invalid."),
  ],
  validationMiddleware,
  saveSubscription
);
router.delete(
  "/push-subscriptions",
  body("endpoint").isURL({ protocols: ["https"], require_protocol: true }).withMessage("A valid push endpoint is required."),
  validationMiddleware,
  removeSubscription
);
router.put(
  "/profile",
  [
    body("name").trim().isLength({ min: 2, max: 100 }).withMessage("Name must contain 2 to 100 characters."),
  ],
  validationMiddleware,
  updateProfile
);

module.exports = router;
