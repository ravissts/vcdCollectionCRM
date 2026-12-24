
const express = require("express");
const router = express.Router();

const { loginUser, forgotPassword } = require("../controllers/authController");

// POST /api/auth/login
router.post("/login", loginUser);
router.post("/forgot-password", forgotPassword);

module.exports = router;
