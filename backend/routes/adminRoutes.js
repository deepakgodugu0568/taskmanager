const express = require("express");
const { param, query } = require("express-validator");
const authMiddleware = require("../middleware/authMiddleware");
const roleMiddleware = require("../middleware/roleMiddleware");
const validationMiddleware = require("../middleware/validationMiddleware");
const {
  getDashboard,
  getUsers,
  getAllTasks,
  deleteUser,
} = require("../controllers/adminController");

const router = express.Router();

router.use(authMiddleware, roleMiddleware("Admin"));
router.get("/dashboard", getDashboard);
router.get("/users", query("search").optional().isLength({ max: 100 }), validationMiddleware, getUsers);
router.get("/tasks", getAllTasks);
router.delete("/users/:id", param("id").isMongoId(), validationMiddleware, deleteUser);

module.exports = router;
