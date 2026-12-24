
const User = require("../models/User");
const Role = require("../models/Role");
const mongoose = require("mongoose");
const notificationEvents = require("../services/notificationEvents");

const supportedRoles = User.schema.path("role").enumValues;
const normalizeMobile = (value) => value.trim().replace(/[\s().-]/g, "");
const validEmail = (value) => /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)+$/.test(value.trim()) && !value.trim().split("@")[0].includes("..");
const validMobile = (value) => value === "" || /^\d{10,11}$/.test(value);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function duplicateEmail(email, excludeId, session) {
  const normalized = email.trim().toLowerCase();
  await User.db.collection("user_contact_locks").updateOne(
    { _id: `email:${normalized}` }, { $inc: { version: 1 } }, { upsert: true, session }
  );
  return Boolean(await User.exists({ email: { $regex: `^\\s*${escapeRegex(normalized)}\\s*$`, $options: "i" }, ...(excludeId ? { _id: { $ne: excludeId } } : {}) }).session(session));
}

async function duplicateMobile(mobile, excludeId, session) {
  if (!mobile) return false;
  // Serialize claims for the same number without requiring a unique index on legacy data.
  await User.db.collection("user_contact_locks").updateOne(
    { _id: `mobile:${mobile}` }, { $inc: { version: 1 } }, { upsert: true, session }
  );
  const pattern = `^[\\s().-]*${[...mobile].map(escapeRegex).join("[\\s().-]*")}[\\s().-]*$`;
  return Boolean(await User.exists({ mobile: { $regex: pattern }, ...(excludeId ? { _id: { $ne: excludeId } } : {}) }).session(session));
}

async function contactTransaction(operation) {
  for (let attempt = 0; ; attempt++) {
    try { return await User.db.transaction(operation); }
    catch (error) {
      if (attempt >= 4 || error.code !== 11000 || !/^(mobile|email):/.test(String(error.keyValue?._id || ""))) throw error;
    }
  }
}

function duplicateKeyResponse(res, error) {
  if (error.code !== 11000) return false;
  if (error.keyPattern?.email) { res.status(409).json({ success: false, message: "Email already exists" }); return true; }
  if (error.keyPattern?.mobile) { res.status(409).json({ success: false, message: "Mobile number already exists" }); return true; }
  return false;
}

async function lockActiveRole(name, session) {
  if (!supportedRoles.includes(name)) return null;
  // Force a write on the same role document that deactivation updates.
  return Role.findOneAndUpdate(
    { name, isActive: true },
    { $inc: { __v: 1 } },
    { session, timestamps: false }
  ).select("_id name").lean();
}

async function validateTeamLeader(req, role, value, currentValue, session) {
  const normalized = value === "" || value === null ? undefined : value;
  if (String(normalized || "") === String(currentValue || "")) return null;
  const actor = mongoose.isObjectIdOrHexString(req.user?.id) && await User.findOne({ _id: req.user.id, role: "Admin", isActive: true }).session(session);
  if (!actor) return { status: 403, message: "Admin access required to assign a team leader" };
  if (normalized && role !== "Sales Executive") return { status: 400, message: "Only Sales Executives can have a team leader" };
  if (normalized && (!mongoose.isObjectIdOrHexString(normalized) || !await User.exists({ _id: normalized, role: "Team Leader", isActive: true }).session(session))) return { status: 400, message: "Select an active Team Leader" };
  return null;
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
      teamLeader,
    } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: "Name, email, password and role are required",
      });
    }

    if (typeof email !== "string" || (mobile != null && typeof mobile !== "string") || typeof password !== "string") {
      return res.status(400).json({ success: false, message: "Invalid email, mobile number or password" });
    }

    if (!validEmail(email)) return res.status(400).json({ success: false, message: "Please enter a valid email address." });
    if (mobile != null && !validMobile(mobile)) return res.status(400).json({ success: false, message: "Mobile number must contain 10 or 11 digits." });

    await notificationEvents.ensureNotificationIndexes();
    const user = await contactTransaction(async (session) => {
      const selectedRole = await lockActiveRole(role, session);
      if (!selectedRole) return null;

      const teamError = await validateTeamLeader(req, role, teamLeader, undefined, session);
      if (teamError) return teamError;
      if (await duplicateEmail(email, null, session)) return { status: 409, message: "Email already exists" };
      const normalizedMobile = mobile || undefined;
      if (await duplicateMobile(normalizedMobile, null, session)) return { status: 409, message: "Mobile number already exists" };
      const [createdUser] = await User.create([{
        name,
        email,
        password,
        mobile: normalizedMobile,
        department,
        role: selectedRole.name,
        roleId: selectedRole._id,
        isActive: isActive ?? true,
        teamLeader: teamLeader || undefined,
      }], { session });
      await notificationEvents.notifyAdminsInTransaction([{ eventKey: `user-created:${createdUser._id}`, title: "New User Created", message: `User ${createdUser.name} created.`, recordType: "user", recordId: createdUser._id, recordNumber: createdUser.email || "" }], session);
      return createdUser;
    });
    if (!user) {
      return res.status(400).json({ success: false, message: "Select a valid, active user role" });
    }

    if (user.status) return res.status(user.status).json({ success: false, message: user.message });
    const userData = await User.findById(user._id).select("-password");

    return res.status(201).json({
      success: true,
      message: "User created successfully",
      data: userData,
    });
  } catch (error) {
    if (duplicateKeyResponse(res, error)) return;
    return res.status(500).json({
      success: false,
      message: error.message || "Unable to create user",
    });
  }
};

// Get All Users
const getAllUsers = async (req, res) => {
  try {
    const viewer = await User.findOne({ _id: req.user.id, isActive: true }).select("role").lean();
    if (!viewer) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    const filter = viewer.role === "Team Leader" ? { role: "Sales Executive", teamLeader: req.user.id } : {};
    const users = await User.find(filter)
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
    const viewer = await User.findOne({ _id: req.user.id, isActive: true }).select("role").lean();
    if (!viewer) return res.status(403).json({ success: false, message: "Account is inactive or unavailable" });
    const filter = { _id: req.params.id, ...(viewer.role === "Team Leader" ? { role: "Sales Executive", teamLeader: req.user.id } : {}) };
    const user = await User.findOne(filter).select("-password");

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
    if ((password != null && typeof password !== "string") || (updateData.mobile != null && typeof updateData.mobile !== "string") || (updateData.email != null && typeof updateData.email !== "string")) {
      return res.status(400).json({ success: false, message: "Invalid email, mobile number or password" });
    }
    if (updateData.email != null && !validEmail(updateData.email)) return res.status(400).json({ success: false, message: "Please enter a valid email address." });
    if (updateData.mobile != null && !validMobile(updateData.mobile)) return res.status(400).json({ success: false, message: "Mobile number must contain 10 or 11 digits." });
    if (typeof password === "string" && password.trim() && password.length < 8) return res.status(400).json({ success: false, message: "Password must contain at least 8 characters" });
    if (typeof updateData.mobile === "string") updateData.mobile = normalizeMobile(updateData.mobile) || undefined;
    // The role reference is resolved from the role name supplied by Sales Team.
    delete updateData.roleId;

    const hasRole = Object.hasOwn(updateData, "role");
    const saveUpdate = async (session = null) => {
      const user = await User.findById(req.params.id).session(session);
      if (!user) return { status: 404, message: "User not found" };
      if (req.user.role !== "Admin" && user.role === "Admin") return { status: 403, message: "Only an Admin can modify an Admin account." };

      if (updateData.email) {
        if (await duplicateEmail(updateData.email, req.params.id, session)) return { status: 409, message: "Email already exists" };
      }
      if (updateData.mobile && await duplicateMobile(updateData.mobile, req.params.id, session)) {
        return { status: 409, message: "Mobile number already exists" };
      }

      let changes = updateData;
      if (hasRole) {
        const selectedRole = await lockActiveRole(updateData.role, session);
        if (!selectedRole) return { status: 400, message: "Select a valid, active user role" };
        changes = { ...updateData, role: selectedRole.name, roleId: selectedRole._id };
      }

      const nextRole = changes.role ?? user.role;
      if (Object.hasOwn(changes, "teamLeader")) {
        const teamError = await validateTeamLeader(req, nextRole, changes.teamLeader, user.teamLeader, session);
        if (teamError) return teamError;
        changes.teamLeader = changes.teamLeader || undefined;
      } else if (nextRole !== "Sales Executive" && user.teamLeader) {
        const teamError = await validateTeamLeader(req, nextRole, undefined, user.teamLeader, session);
        if (teamError) return teamError;
        changes = { ...changes, teamLeader: undefined };
      }
      if (nextRole !== "Sales Executive" && changes.teamLeader) return { status: 400, message: "Only Sales Executives can have a team leader" };
      Object.assign(user, changes);
      if (typeof password === "string" && password.trim()) user.password = password;
      await user.save({ session });
      return { user };
    };

    const result = await (req.user.role !== "Admin" || hasRole || updateData.mobile || updateData.email ? contactTransaction(saveUpdate) : saveUpdate());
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
    if (duplicateKeyResponse(res, error)) return;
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

    const user = req.user.role === "Admin"
      ? await User.findByIdAndUpdate(req.params.id, { isActive }, { new: true, runValidators: true }).select("-password")
      : await User.findOneAndUpdate({ _id: req.params.id, role: { $ne: "Admin" } }, { isActive }, { new: true, runValidators: true }).select("-password");

    if (!user) {
      if (req.user.role !== "Admin" && await User.exists({ _id: req.params.id, role: "Admin" })) {
        return res.status(403).json({ success: false, message: "Only an Admin can modify an Admin account." });
      }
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
