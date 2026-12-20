const express = require("express");
const { body, param, query } = require("express-validator");
const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");
const validationMiddleware = require("../middleware/validationMiddleware");
const upload = require("../middleware/uploadMiddleware");
const {
  createTask,
  getTasks,
  getTaskById,
  updateTask,
  deleteTask,
  uploadAttachment,
  downloadAttachment,
  deleteAttachment,
  exportTasks,
} = require("../controllers/taskController");

const router = express.Router();

const taskFields = [
  body("title").optional().trim().isLength({ min: 2, max: 150 }).withMessage("Title must contain 2 to 150 characters."),
  body("description").optional().isLength({ max: 2000 }).withMessage("Description cannot exceed 2000 characters."),
  body("subject").optional().trim().isLength({ min: 2, max: 100 }).withMessage("Subject must contain 2 to 100 characters."),
  body("priority").optional().isIn(["Low", "Medium", "High"]).withMessage("Priority must be Low, Medium, or High."),
  body("status").optional().isIn(["Pending", "In Progress", "Completed"]).withMessage("Status is invalid."),
  body("dueDate").optional().isISO8601().toDate().withMessage("Due date must be a valid date."),
];

router.use(authMiddleware);
router.get("/export/csv", roleMiddleware("Student", "Admin"), exportTasks);

router.post(
  "/",
  roleMiddleware("Student"),
  [
    body("title").trim().isLength({ min: 2, max: 150 }).withMessage("Title must contain 2 to 150 characters."),
    body("description").optional().isLength({ max: 2000 }).withMessage("Description cannot exceed 2000 characters."),
    body("subject").trim().isLength({ min: 2, max: 100 }).withMessage("Subject must contain 2 to 100 characters."),
    body("priority").optional().isIn(["Low", "Medium", "High"]).withMessage("Priority must be Low, Medium, or High."),
    body("status").optional().isIn(["Pending", "In Progress", "Completed"]).withMessage("Status is invalid."),
    body("dueDate").isISO8601().toDate().withMessage("Due date must be a valid date."),
  ],
  validationMiddleware,
  createTask
);

router.get(
  "/",
  roleMiddleware("Student", "Admin"),
  [
    query("status").optional().isIn(["Pending", "In Progress", "Completed"]),
    query("priority").optional().isIn(["Low", "Medium", "High"]),
    query("subject").optional().isLength({ max: 100 }),
    query("search").optional().isLength({ max: 100 }),
    query("sort").optional().isIn(["dueDate", "createdAt", "priority", "title"]),
    query("order").optional().isIn(["asc", "desc"]),
    query("page").optional().isInt({ min: 1 }),
    query("limit").optional().isInt({ min: 1, max: 100 }),
  ],
  validationMiddleware,
  getTasks
);
router.get("/:id", roleMiddleware("Student", "Admin"), param("id").isMongoId(), validationMiddleware, getTaskById);
router.put("/:id", roleMiddleware("Student"), param("id").isMongoId(), ...taskFields, validationMiddleware, updateTask);
router.delete("/:id", roleMiddleware("Student"), param("id").isMongoId(), validationMiddleware, deleteTask);
router.post("/:id/attachment", roleMiddleware("Student"), param("id").isMongoId(), validationMiddleware, upload.single("attachment"), uploadAttachment);
router.get("/:id/download", roleMiddleware("Student", "Admin"), param("id").isMongoId(), validationMiddleware, downloadAttachment);
router.delete("/:id/attachment", roleMiddleware("Student", "Admin"), param("id").isMongoId(), validationMiddleware, deleteAttachment);

module.exports = router;
