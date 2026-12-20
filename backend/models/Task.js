const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: [150, "Title cannot exceed 150 characters"],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, "Description cannot exceed 2000 characters"],
      default: "",
    },
    subject: {
      type: String,
      required: [true, "Subject is required"],
      trim: true,
      maxlength: [100, "Subject cannot exceed 100 characters"],
    },
    priority: {
      type: String,
      enum: ["Low", "Medium", "High"],
      default: "Medium",
    },
    status: {
      type: String,
      enum: ["Pending", "In Progress", "Completed"],
      default: "Pending",
    },
    dueDate: {
      type: Date,
      required: [true, "Due date is required"],
    },
    reminderSentForDueDate: {
      type: Date,
      default: null,
      select: false,
    },
    reminderClaimedForDueDate: {
      type: Date,
      default: null,
      select: false,
    },
    reminderClaimedAt: {
      type: Date,
      default: null,
      select: false,
    },
    attachment: {
      originalName: { type: String, default: null },
      storedName: { type: String, default: null },
      storageType: { type: String, enum: ["local", "gridfs"], default: null },
      mimeType: { type: String, default: null },
      size: { type: Number, default: null },
      uploadedAt: { type: Date, default: null },
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Task owner is required"],
    },
  },
  { timestamps: true }
);

taskSchema.index({ title: "text", description: "text", subject: "text" });
taskSchema.index({ user: 1, status: 1, priority: 1, dueDate: 1 });
taskSchema.index({ status: 1, dueDate: 1, reminderSentForDueDate: 1 });

module.exports = mongoose.model("Task", taskSchema);
