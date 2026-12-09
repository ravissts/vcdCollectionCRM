
const User = require("../models/User");
const Role = require("../models/Role");

const supportedRoles = User.schema.path("role").enumValues;

async function lockActiveRole(name, session) {
  if (!supportedRoles.includes(name)) return null;
  // Force a write on the same role document that deactivation updates.
  return Role.findOneAndUpdate(
    { name, isActive: true },
    { $inc: { __v: 1 } },
    { session, timestamps: false }
  ).select("_id name").lean();
}

// Create User
const createUser = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      mobile,
      department,
      role,
      isActive,
    } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: "Name, email, password and role are required",
      });
    }

    const existingUser = await User.findOne({
      email: email.trim().toLowerCase(),
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "User with this email already exists",
      });
    }

    const user = await User.db.transaction(async (session) => {
      const selectedRole = await lockActiveRole(role, session);
      if (!selectedRole) return null;

      const [createdUser] = await User.create([{
        name,
        email,
        password,
        mobile,
        department,
        role: selectedRole.name,
        roleId: selectedRole._id,
        isActive: isActive ?? true,
      }], { session });
      return createdUser;
    });
    if (!user) {
      return res.status(400).json({ success: false, message: "Select a valid, active user role" });
    }

    const userData = await User.findById(user._id).select("-password");

    return res.status(201).json({
      success: true,
      message: "User created successfully",
      data: userData,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Unable to create user",
    });
  }
};

// Get All Users
const getAllUsers = async (req, res) => {
  try {
    const users = await User.find()
      .select("-password")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      totalUsers: users.length,
      data: users,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Unable to fetch users",
    });
  }
};

// Get Single User
const getSingleUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Unable to fetch user",
    });
  }
};

// Update User
const updateUser = async (req, res) => {
  try {
    const { password, ...updateData } = req.body;
    // The role reference is resolved from the role name supplied by Sales Team.
    delete updateData.roleId;

    const hasRole = Object.hasOwn(updateData, "role");
    const saveUpdate = async (session = null) => {
      const user = await User.findById(req.params.id).session(session);
      if (!user) return { status: 404, message: "User not found" };

      if (updateData.email) {
        const existingUser = await User.findOne({
          email: updateData.email.trim().toLowerCase(),
          _id: { $ne: req.params.id },
        }).session(session);
        if (existingUser) return { status: 409, message: "Email already exists" };
      }

      let changes = updateData;
      if (hasRole) {
        const selectedRole = await lockActiveRole(updateData.role, session);
        if (!selectedRole) return { status: 400, message: "Select a valid, active user role" };
        changes = { ...updateData, role: selectedRole.name, roleId: selectedRole._id };
      }

      Object.assign(user, changes);
      if (password) user.password = password;
      await user.save({ session });
      return { user };
    };

    const result = await (hasRole ? User.db.transaction(saveUpdate) : saveUpdate());
    if (!result.user) {
      return res.status(result.status).json({ success: false, message: result.message });
    }

    const updatedUser = await User.findById(result.user._id).select("-password");

    return res.status(200).json({
      success: true,
      message: "User updated successfully",
      data: updatedUser,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Unable to update user",
    });
  }
};

// Delete User
const deleteUser = async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "User deleted successfully",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Unable to delete user",
    });
  }
};

// Update User Status
const updateUserStatus = async (req, res) => {
  try {
    const { isActive } = req.body;

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid status",
      });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive },
      { new: true, runValidators: true }
    ).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "User status updated successfully",
      data: user,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Unable to update user status",
    });
  }
};


module.exports = {
  createUser,
  getAllUsers,
  getSingleUser,
  updateUser,
  deleteUser,
  updateUserStatus,
};
