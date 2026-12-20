const User = require("../models/User");
const Task = require("../models/Task");
const { deleteStoredAttachment } = require("../utils/attachmentStorage");

async function getDashboard(req, res, next) {
  try {
    const [
      totalUsers,
      totalTasks,
      pendingTasks,
      inProgressTasks,
      completedTasks,
    ] = await Promise.all([
      User.countDocuments(),
      Task.countDocuments(),
      Task.countDocuments({ status: "Pending" }),
      Task.countDocuments({ status: "In Progress" }),
      Task.countDocuments({ status: "Completed" }),
    ]);

    res.status(200).json({
      success: true,
      message: "Admin dashboard retrieved successfully.",
      data: {
        statistics: {
          totalUsers,
          totalTasks,
          pendingTasks,
          inProgressTasks,
          completedTasks,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

async function getUsers(req, res, next) {
  try {
    const search = req.query.search ? req.query.search.trim() : "";
    const filter = search
      ? {
          $or: [
            { name: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") },
            { email: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") },
          ],
        }
      : {};

    const users = await User.find(filter).sort({ createdAt: -1 }).select("_id name email role createdAt");
    res.status(200).json({
      success: true,
      message: "Users retrieved successfully.",
      data: { users },
    });
  } catch (error) {
    next(error);
  }
}

async function getAllTasks(req, res, next) {
  try {
    const tasks = await Task.find()
      .populate("user", "name email")
      .sort({ createdAt: -1 })
      .limit(500);
    res.status(200).json({
      success: true,
      message: "All tasks retrieved successfully.",
      data: { tasks },
    });
  } catch (error) {
    next(error);
  }
}

async function deleteUser(req, res, next) {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot delete your own admin account.",
      });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const userTasks = await Task.find({ user: user._id }).select("attachment");
    for (const task of userTasks) {
      if (task.attachment && task.attachment.storedName) {
        try {
          await deleteStoredAttachment(task.attachment.toObject());
        } catch (error) {
          console.error("Could not remove a deleted user's task attachment:", error.message);
        }
      }
    }
    await Task.deleteMany({ user: user._id });
    await user.deleteOne();
    res.status(200).json({
      success: true,
      message: "User and their tasks deleted successfully.",
      data: null,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { getDashboard, getUsers, getAllTasks, deleteUser };
