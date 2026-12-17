
const User = require("../models/User");
const jwt = require("jsonwebtoken");
const { notifyAdmins } = require("../services/notificationEvents");

const forgotPassword = async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: "Enter a valid email address" });
  }
  try {
    const user = await User.findOne({ email, role: { $in: ["Sales Executive", "Team Leader"] } }).select("name email").lean();
    if (user) {
      const hour = Math.floor(Date.now() / 3600000);
      await notifyAdmins({
        eventKey: `password-assistance:${user._id}:${hour}`,
        title: "Password assistance requested",
        message: `Password assistance requested for ${user.name} (${user.email}).`,
        recordType: "user",
        recordId: user._id,
        recordNumber: user.email,
      });
    }
    return res.status(202).json({ success: true, message: "If the email belongs to a sales member, the request has been sent." });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to send request. Please contact your Admin." });
  }
};

// LOGIN USER
const loginUser = async (req, res) => {
  try {
    const { email, password, role } = req.body;

    // Validate required fields
    if (!email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: "Email, password and role are required",
      });
    }

    // Validate role
    const allowedRoles = [
      "Admin",
      "Team Leader",
      "Sales Executive",
    ];

    if (!allowedRoles.includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user role",
      });
    }

    // Find user by email and get password
    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // Verify selected role
    if (user.role !== role) {
      return res.status(401).json({
        success: false,
        message: "Selected role does not match your account",
      });
    }

    // Check active status
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive. Contact Admin.",
      });
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // Check JWT secret
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({
        success: false,
        message: "JWT configuration is missing",
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        id: user._id,
        role: user.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "1d",
      }
    );

    // Send successful response
    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });

  } catch (error) {
    console.error("Login Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

module.exports = {
  loginUser,
  forgotPassword,
};
