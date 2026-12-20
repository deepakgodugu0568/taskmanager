const Task = require("../models/Task");
const fs = require("fs");
const fsPromises = require("fs/promises");
const path = require("path");
const os = require("os");
const { Readable, Transform, PassThrough, pipeline } = require("stream");
const { promisify } = require("util");
const {
  createAttachmentReadStream,
  deleteStoredAttachment,
  removeIncomingUpload,
  saveIncomingAttachment,
} = require("../utils/attachmentStorage");

const exportsDirectory = process.env.VERCEL
  ? path.join(os.tmpdir(), "taskflow", "exports")
  : path.join(__dirname, "..", "exports");
const pipelineAsync = promisify(pipeline);

function escapeCsv(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

async function exportTasks(req, res, next) {
  let filePath;

  try {
    await fsPromises.mkdir(exportsDirectory, { recursive: true });
    const filter = req.user.role === "Admin" ? {} : { user: req.user._id };
    const fileName = `tasks-${req.user._id}-${Date.now()}.csv`;
    filePath = path.join(exportsDirectory, fileName);

    let headerWritten = false;
    const csvTransform = new Transform({
      objectMode: true,
      transform(task, encoding, callback) {
        try {
          const row = [
            escapeCsv(task.title),
            escapeCsv(task.description),
            escapeCsv(task.subject),
            escapeCsv(task.priority),
            escapeCsv(task.status),
            escapeCsv(task.dueDate ? new Date(task.dueDate).toISOString() : ""),
            escapeCsv(task.createdAt ? new Date(task.createdAt).toISOString() : ""),
          ].join(",");

          const csvChunk = headerWritten ? `${row}\n` : `${[
            escapeCsv("Task title"),
            escapeCsv("Description"),
            escapeCsv("Subject"),
            escapeCsv("Priority"),
            escapeCsv("Status"),
            escapeCsv("Due date"),
            escapeCsv("Created date"),
          ].join(",")}\n${row}\n`;
          headerWritten = true;

          callback(null, Buffer.from(csvChunk, "utf8"));
        } catch (error) {
          callback(error);
        }
      },
      flush(callback) {
        if (!headerWritten) {
          const header = [
            escapeCsv("Task title"),
            escapeCsv("Description"),
            escapeCsv("Subject"),
            escapeCsv("Priority"),
            escapeCsv("Status"),
            escapeCsv("Due date"),
            escapeCsv("Created date"),
          ].join(",");
          callback(null, Buffer.from(`${header}\n`, "utf8"));
          return;
        }
        callback();
      },
    });

    const taskCursor = Task.find(filter).lean().cursor();
    const readableSource = Readable.from(taskCursor);
    const passThrough = new PassThrough();
    const writableFile = fs.createWriteStream(filePath);

    await pipelineAsync(readableSource, csvTransform, passThrough, writableFile);

    res.download(filePath, "taskflow-tasks.csv", async (error) => {
      await fsPromises.unlink(filePath).catch(() => {});
      if (error) {
        next(error);
      }
    });
  } catch (error) {
    if (filePath) {
      await fsPromises.unlink(filePath).catch(() => {});
    }
    next(error);
  }
}

function userCanAccessTask(task, user) {
  return user.role === "Admin" || task.user.toString() === user._id.toString();
}

async function uploadAttachment(req, res, next) {
  let newAttachment;
  let taskUpdated = false;

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "An attachment file is required.",
      });
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      await removeIncomingUpload(req.file);
      return res.status(404).json({
        success: false,
        message: "Task not found.",
      });
    }

    if (task.user.toString() !== req.user._id.toString()) {
      await removeIncomingUpload(req.file);
      return res.status(403).json({
        success: false,
        message: "You do not have permission to attach files to this task.",
      });
    }

    const previousAttachment = task.attachment && task.attachment.storedName
      ? task.attachment.toObject()
      : null;
    newAttachment = await saveIncomingAttachment(req.file);

    task.attachment = {
      originalName: req.file.originalname,
      storedName: newAttachment.storedName,
      storageType: newAttachment.storageType,
      mimeType: req.file.mimetype,
      size: req.file.size,
      uploadedAt: new Date(),
    };
    await task.save();
    taskUpdated = true;

    if (previousAttachment) {
      try {
        await deleteStoredAttachment(previousAttachment);
      } catch (error) {
        console.error("Could not remove the replaced task attachment:", error.message);
      }
    }

    res.status(200).json({
      success: true,
      message: "Attachment uploaded successfully.",
      data: {
        attachment: task.attachment,
      },
    });
  } catch (error) {
    try {
      if (newAttachment && !taskUpdated) {
        await deleteStoredAttachment(newAttachment);
      } else if (!newAttachment && req.file) {
        await removeIncomingUpload(req.file);
      }
    } catch (cleanupError) {
      console.error("Could not clean up a failed task attachment upload:", cleanupError.message);
    }
    next(error);
  }
}

async function downloadAttachment(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found.",
      });
    }

    if (!userCanAccessTask(task, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to download this attachment.",
      });
    }

    if (!task.attachment || !task.attachment.storedName) {
      return res.status(404).json({
        success: false,
        message: "This task has no attachment.",
      });
    }

    res.setHeader("Content-Type", task.attachment.mimeType || "application/octet-stream");
    const safeFileName = (task.attachment.originalName || "task-attachment").replace(/["\\]/g, "");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFileName}"`);

    const stream = createAttachmentReadStream(task.attachment);
    stream.on("error", (error) => {
      if (!res.headersSent && (error.code === "ENOENT" || error.name === "FileNotFound")) {
        res.status(404).json({
          success: false,
          message: "The stored attachment file was not found.",
        });
        return;
      }
      next(error);
    });
    stream.pipe(res);
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({
        success: false,
        message: "The stored attachment file was not found.",
      });
    }
    next(error);
  }
}

async function deleteAttachment(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found.",
      });
    }

    if (!userCanAccessTask(task, req.user)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete this attachment.",
      });
    }

    if (!task.attachment || !task.attachment.storedName) {
      return res.status(404).json({
        success: false,
        message: "This task has no attachment.",
      });
    }

    await deleteStoredAttachment(task.attachment);

    task.attachment = {
      originalName: null,
      storedName: null,
      storageType: null,
      mimeType: null,
      size: null,
      uploadedAt: null,
    };
    await task.save();

    res.status(200).json({
      success: true,
      message: "Attachment deleted successfully.",
      data: null,
    });
  } catch (error) {
    next(error);
  }
}

async function createTask(req, res, next) {
  try {
    const task = await Task.create({
      title: req.body.title,
      description: req.body.description || "",
      subject: req.body.subject,
      priority: req.body.priority || "Medium",
      status: req.body.status || "Pending",
      dueDate: req.body.dueDate,
      user: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: "Task created successfully.",
      data: { task },
    });
  } catch (error) {
    next(error);
  }
}

async function getTasks(req, res, next) {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 10, 1), 100);
    const filter = req.user.role === "Admin" ? {} : { user: req.user._id };

    if (req.query.status) {
      filter.status = req.query.status;
    }
    if (req.query.priority) {
      filter.priority = req.query.priority;
    }
    if (req.query.subject) {
      filter.subject = new RegExp(req.query.subject.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    }
    if (req.query.search) {
      const escapedSearch = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const searchExpression = new RegExp(escapedSearch, "i");
      filter.$or = [
        { title: searchExpression },
        { description: searchExpression },
        { subject: searchExpression },
      ];
    }

    const sortFields = {
      dueDate: "dueDate",
      createdAt: "createdAt",
      priority: "priority",
      title: "title",
    };
    const sortField = sortFields[req.query.sort] || "createdAt";
    const sortDirection = req.query.order === "asc" ? 1 : -1;
    const sort = { [sortField]: sortDirection };

    const [tasks, total] = await Promise.all([
      Task.find(filter)
        .populate("user", "name email")
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit),
      Task.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      message: "Tasks retrieved successfully.",
      data: {
        tasks,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(Math.ceil(total / limit), 1),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

async function getTaskById(req, res, next) {
  try {
    const task = await Task.findById(req.params.id).populate("user", "name email");
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found.",
      });
    }

    if (req.user.role !== "Admin" && task.user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this task.",
      });
    }

    res.status(200).json({
      success: true,
      message: "Task retrieved successfully.",
      data: { task },
    });
  } catch (error) {
    next(error);
  }
}

async function updateTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found.",
      });
    }

    if (task.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update this task.",
      });
    }

    const allowedFields = ["title", "description", "subject", "priority", "status", "dueDate"];
    const previousDueDate = task.dueDate.getTime();
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        task[field] = req.body[field];
      }
    }
    if (task.dueDate.getTime() !== previousDueDate) {
      task.reminderSentForDueDate = null;
      task.reminderClaimedForDueDate = null;
      task.reminderClaimedAt = null;
    }
    await task.save();

    res.status(200).json({
      success: true,
      message: "Task updated successfully.",
      data: { task },
    });
  } catch (error) {
    next(error);
  }
}

async function deleteTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found.",
      });
    }

    if (task.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to delete this task.",
      });
    }

    const deletedAttachment = task.attachment && task.attachment.storedName
      ? task.attachment.toObject()
      : null;
    await task.deleteOne();
    if (deletedAttachment) {
      try {
        await deleteStoredAttachment(deletedAttachment);
      } catch (error) {
        console.error("Could not remove the deleted task's attachment:", error.message);
      }
    }
    res.status(200).json({
      success: true,
      message: "Task deleted successfully.",
      data: null,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createTask,
  getTasks,
  getTaskById,
  updateTask,
  deleteTask,
  uploadAttachment,
  downloadAttachment,
  deleteAttachment,
  exportTasks,
};
