
const express = require("express");
const router = express.Router();

const {
  createUser,
  getAllUsers,
  getSingleUser,
  updateUser,
  deleteUser,
  updateUserStatus,
} = require("../controllers/userController");

const authMiddleware = require("../middleware/authMiddleware");

// Protected User APIs
router.post("/", authMiddleware, createUser);
router.get("/", authMiddleware, getAllUsers);
router.get("/:id", authMiddleware, getSingleUser);
router.put("/:id", authMiddleware, updateUser);
router.delete("/:id", authMiddleware, deleteUser);
router.patch("/:id/status", authMiddleware, updateUserStatus);

module.exports = router;
