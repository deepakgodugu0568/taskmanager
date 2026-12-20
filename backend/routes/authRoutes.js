const express = require("express");
const { body } = require("express-validator");
const { rateLimit } = require("express-rate-limit");
const {
  register,
  login,
  getMe,
  changePassword,
  requestPasswordReset,
  resetPassword,
} = require("../controllers/authController");
const authMiddleware = require("../middleware/authMiddleware");
const validationMiddleware = require("../middleware/validationMiddleware");

const router = express.Router();
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler(req, res) {
    res.status(429).json({
      success: false,
      message: "Too many password reset attempts. Please try again later.",
    });
  },
});

router.post(
  "/register",
  [
    body("name").trim().isLength({ min: 2, max: 100 }).withMessage("Name must contain 2 to 100 characters."),
    body("email").trim().isEmail().normalizeEmail().withMessage("Enter a valid email address."),
    body("password").isLength({ min: 8, max: 128 }).withMessage("Password must contain at least 8 characters."),
    body("confirmPassword").custom((value, { req }) => {
      if (value !== req.body.password) {
        throw new Error("Passwords do not match.");
      }
      return true;
    }),
  ],
  validationMiddleware,
  register
);

router.post(
  "/login",
  [
    body("email").trim().isEmail().normalizeEmail().withMessage("Enter a valid email address."),
    body("password").notEmpty().withMessage("Password is required."),
  ],
  validationMiddleware,
  login
);

router.post(
  "/forgot-password",
  passwordResetLimiter,
  body("email").trim().isEmail().normalizeEmail().withMessage("Enter a valid email address."),
  validationMiddleware,
  requestPasswordReset
);

router.post(
  "/reset-password",
  passwordResetLimiter,
  [
    body("token").isString().isLength({ min: 64, max: 64 }).isHexadecimal().withMessage("The reset token is invalid."),
    body("password").isLength({ min: 8, max: 128 }).withMessage("Password must contain 8 to 128 characters."),
    body("confirmPassword").custom((value, { req }) => {
      if (value !== req.body.password) {
        throw new Error("Password confirmation does not match.");
      }
      return true;
    }),
  ],
  validationMiddleware,
  resetPassword
);

router.get("/me", authMiddleware, getMe);

router.put(
  "/change-password",
  authMiddleware,
  [
    body("currentPassword").notEmpty().withMessage("Current password is required."),
    body("newPassword").isLength({ min: 8, max: 128 }).withMessage("New password must contain at least 8 characters."),
    body("confirmPassword").custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error("Password confirmation does not match.");
      }
      return true;
    }),
  ],
  validationMiddleware,
  changePassword
);

module.exports = router;
