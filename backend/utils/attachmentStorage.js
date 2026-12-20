const fs = require("fs");
const fsPromises = require("fs/promises");
const path = require("path");
const { Readable } = require("stream");
const { promisify } = require("util");
const mongoose = require("mongoose");

const uploadsDirectory = path.join(__dirname, "..", "uploads");
const pipeline = promisify(require("stream").pipeline);
let gridFsBucket;
let bucketDatabase;

function isGridFsEnabled() {
  return process.env.ATTACHMENT_STORAGE === "gridfs" || process.env.VERCEL === "1";
}

function getGridFsBucket() {
  const database = mongoose.connection.db;
  if (!database) {
    throw new Error("Connect to MongoDB before accessing GridFS attachments.");
  }

  if (gridFsBucket && bucketDatabase === database) {
    return gridFsBucket;
  }

  gridFsBucket = new mongoose.mongo.GridFSBucket(database, { bucketName: "taskAttachments" });
  bucketDatabase = database;
  return gridFsBucket;
}

function resolveStorageType(attachment) {
  if (attachment.storageType) {
    return attachment.storageType;
  }
  if (isGridFsEnabled() && mongoose.Types.ObjectId.isValid(attachment.storedName)) {
    return "gridfs";
  }
  return "local";
}

async function saveIncomingAttachment(file) {
  if (!isGridFsEnabled()) {
    return {
      storedName: file.filename,
      storageType: "local",
    };
  }

  if (!file.buffer) {
    throw new Error("Attachment bytes are missing from the upload.");
  }

  const id = new mongoose.Types.ObjectId();
  const uploadStream = getGridFsBucket().openUploadStreamWithId(id, file.originalname, {
    contentType: file.mimetype,
  });

  try {
    await pipeline(Readable.from([file.buffer]), uploadStream);
  } catch (error) {
    await uploadStream.abort().catch(() => {});
    throw error;
  }

  return {
    storedName: id.toHexString(),
    storageType: "gridfs",
  };
}

async function removeIncomingUpload(file) {
  if (file && file.path) {
    await fsPromises.unlink(file.path).catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

async function deleteStoredAttachment(attachment) {
  if (!attachment || !attachment.storedName) {
    return;
  }

  if (resolveStorageType(attachment) === "gridfs") {
    if (!mongoose.Types.ObjectId.isValid(attachment.storedName)) {
      throw new Error("The stored GridFS attachment identifier is invalid.");
    }

    const id = new mongoose.Types.ObjectId(attachment.storedName);
    const existingFile = await getGridFsBucket().find({ _id: id }).limit(1).next();
    if (existingFile) {
      await getGridFsBucket().delete(id);
    }
    return;
  }

  const filePath = path.join(uploadsDirectory, path.basename(attachment.storedName));
  await fsPromises.unlink(filePath).catch((error) => {
    if (error.code !== "ENOENT") throw error;
  });
}

function createAttachmentReadStream(attachment) {
  if (resolveStorageType(attachment) === "gridfs") {
    if (!mongoose.Types.ObjectId.isValid(attachment.storedName)) {
      throw new Error("The stored GridFS attachment identifier is invalid.");
    }
    return getGridFsBucket().openDownloadStream(new mongoose.Types.ObjectId(attachment.storedName));
  }

  const filePath = path.join(uploadsDirectory, path.basename(attachment.storedName));
  return fs.createReadStream(filePath);
}

module.exports = {
  createAttachmentReadStream,
  deleteStoredAttachment,
  isGridFsEnabled,
  removeIncomingUpload,
  saveIncomingAttachment,
};
