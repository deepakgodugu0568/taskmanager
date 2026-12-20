const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const { isGridFsEnabled } = require("../utils/attachmentStorage");

const uploadsDirectory = path.join(__dirname, "..", "uploads");
const gridFsEnabled = isGridFsEnabled();
if (!gridFsEnabled) {
  fs.mkdirSync(uploadsDirectory, { recursive: true });
}

const diskStorage = multer.diskStorage({
  destination(req, file, callback) {
    callback(null, uploadsDirectory);
  },
  filename(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    const uniqueName = `${crypto.randomUUID()}${extension}`;
    callback(null, uniqueName);
  },
});

const allowedMimeTypes = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "image/jpeg",
  "image/png",
]);

const upload = multer({
  storage: gridFsEnabled ? multer.memoryStorage() : diskStorage,
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    if (!allowedMimeTypes.has(file.mimetype)) {
      const error = new Error("Unsupported attachment type.");
      error.statusCode = 400;
      return callback(error);
    }
    callback(null, true);
  },
});

module.exports = upload;
