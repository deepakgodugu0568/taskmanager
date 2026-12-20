const bcrypt = require("bcryptjs");
const { createHash, randomBytes } = require("crypto");
const User = require("../models/User");
const generateToken = require("../utils/generateToken");
const { sendPasswordResetEmail } = require("../utils/sendPasswordResetEmail");

const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account already exists with that email.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: passwordHash,
      role: "Student",
    });

    return res.status(201).json({
      success: true,
      message: "Registration successful.",
      data: {
        token: generateToken(user._id),
        user: publicUser(user),
      },
    });
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.password);
    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Login successful.",
      data: {
        token: generateToken(user._id),
        user: publicUser(user),
      },
    });
  } catch (error) {
    next(error);
  }
}

function getMe(req, res) {
  res.status(200).json({
    success: true,
    message: "Authenticated user retrieved.",
    data: { user: publicUser(req.user) },
  });
}

async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select("+password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const passwordMatches = await bcrypt.compare(currentPassword, user.password);
    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    user.password = await bcrypt.hash(newPassword, 12);
    user.resetPasswordTokenHash = undefined;
    user.resetPasswordExpiresAt = undefined;
    await user.save();

    res.status(200).json({
      success: true,
      message: "Password changed successfully.",
      data: null,
    });
  } catch (error) {
    next(error);
  }
}

async function requestPasswordReset(req, res, next) {
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
    return res.status(503).json({
      success: false,
      message: "Password reset is not configured yet. Please contact support.",
    });
  }

  try {
    const email = req.body.email.toLowerCase().trim();
    const user = await User.findOne({ email });

    if (user) {
      const resetToken = randomBytes(32).toString("hex");
      const resetTokenHash = createHash("sha256").update(resetToken).digest("hex");
      const configuredBaseUrl = process.env.APP_BASE_URL
        || (process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`)
        || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)
        || process.env.CLIENT_URL
        || "http://127.0.0.1:5500";
      const resetUrl = new URL("/reset-password.html", configuredBaseUrl);
      resetUrl.searchParams.set("token", resetToken);

      user.resetPasswordTokenHash = resetTokenHash;
      user.resetPasswordExpiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
      await user.save();

      try {
        await sendPasswordResetEmail({ recipient: user.email, resetUrl: resetUrl.toString() });
      } catch (error) {
        console.error("Password reset email delivery failed:", error.message);
        await User.updateOne(
          { _id: user._id, resetPasswordTokenHash: resetTokenHash },
          { $unset: { resetPasswordTokenHash: 1, resetPasswordExpiresAt: 1 } }
        );
        return res.status(502).json({
          success: false,
          message: "The reset email could not be sent. Please try again later.",
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: "If an account exists for that email, a password reset link will be sent.",
      data: null,
    });
  } catch (error) {
    return next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const tokenHash = createHash("sha256").update(req.body.token).digest("hex");
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const user = await User.findOneAndUpdate(
      {
        resetPasswordTokenHash: tokenHash,
        resetPasswordExpiresAt: { $gt: new Date() },
      },
      {
        $set: { password: passwordHash },
        $unset: { resetPasswordTokenHash: 1, resetPasswordExpiresAt: 1 },
      },
      { new: true, runValidators: true }
    );

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "This password reset link is invalid or has expired. Request a new one.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Password updated. You can now sign in.",
      data: null,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  register,
  login,
  getMe,
  changePassword,
  requestPasswordReset,
  resetPassword,
};
