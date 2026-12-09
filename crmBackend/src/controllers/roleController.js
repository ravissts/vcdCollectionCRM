const mongoose = require("mongoose");
const Role = require("../models/Role");
const User = require("../models/User");

const roleFields = "name description permissions isSystem isActive createdAt updatedAt";
const editableFields = ["name", "description", "permissions"];
const reservedPermissionKeys = new Set(["__proto__", "prototype", "constructor"]);

function sendError(res, status, message) {
  return res.status(status).json({ success: false, message });
}

function serializeRole(role) {
  const { _id, name, description = "", permissions, isSystem, isActive, createdAt, updatedAt } =
    role.toJSON({ flattenMaps: true });
  return { _id, name, description, permissions, isSystem, isActive, createdAt, updatedAt };
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateRole(body, creating = false) {
  if (!isObject(body) || Object.keys(body).some(key => !editableFields.includes(key))) {
    return "Submit only name, description and permissions";
  }
  if ((creating || Object.hasOwn(body, "name")) && (typeof body.name !== "string" || !body.name.trim())) {
    return "Role name is required and must be a non-empty string";
  }
  if (Object.hasOwn(body, "description") && typeof body.description !== "string") {
    return "Description must be a string";
  }
  if (Object.hasOwn(body, "permissions")) {
    if (!isObject(body.permissions) || Object.entries(body.permissions).some(([key, value]) =>
      !key.trim() || key.startsWith("$") || key.includes(".") || key.includes("\0") ||
      reservedPermissionKeys.has(key) || typeof value !== "boolean"
    )) {
      return "Permissions must be an object with valid non-empty keys and boolean values";
    }
  }
}

function sendRoleError(res, error, fallback) {
  if (error.code === 11000) return sendError(res, 409, "A role with this name already exists");
  return sendError(res, 500, fallback);
}

async function getAllRoles(req, res) {
  try {
    const roles = await Role.find().select(roleFields).sort({ name: 1 });
    return res.status(200).json({
      success: true,
      totalRoles: roles.length,
      data: roles.map(serializeRole),
    });
  } catch (error) {
    return sendRoleError(res, error, "Unable to fetch roles");
  }
}

async function getRole(req, res) {
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) return sendError(res, 400, "Invalid role ID");

  try {
    const role = await Role.findById(id).select(roleFields);
    if (!role) return sendError(res, 404, "Role not found");
    return res.status(200).json({ success: true, data: serializeRole(role) });
  } catch (error) {
    return sendRoleError(res, error, "Unable to fetch role");
  }
}

async function createRole(req, res) {
  if (req.user.role !== "Admin") return sendError(res, 403, "Admin access required");
  const validationError = validateRole(req.body, true);
  if (validationError) return sendError(res, 400, validationError);

  try {
    await Role.init();
    const { name, description, permissions } = req.body;
    const role = await Role.create({ name, description, permissions, isSystem: false, isActive: true });
    return res.status(201).json({ success: true, message: "Role created successfully", data: serializeRole(role) });
  } catch (error) {
    return sendRoleError(res, error, "Unable to create role");
  }
}

async function updateRole(req, res) {
  if (req.user.role !== "Admin") return sendError(res, 403, "Admin access required");
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) return sendError(res, 400, "Invalid role ID");
  const validationError = validateRole(req.body);
  if (validationError) return sendError(res, 400, validationError);

  try {
    const role = await Role.findById(id);
    if (!role) return sendError(res, 404, "Role not found");
    const { name, description, permissions } = req.body;
    if (role.isSystem && name !== undefined && name.trim() !== role.name) {
      return sendError(res, 400, "System roles cannot be renamed");
    }
    if (name !== undefined) {
      await Role.init();
      role.name = name;
    }
    if (description !== undefined) role.description = description;
    if (permissions !== undefined) role.permissions = permissions;
    await role.save();
    return res.status(200).json({ success: true, message: "Role updated successfully", data: serializeRole(role) });
  } catch (error) {
    return sendRoleError(res, error, "Unable to update role");
  }
}

async function updateRoleStatus(req, res) {
  if (req.user.role !== "Admin") return sendError(res, 403, "Admin access required");
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) return sendError(res, 400, "Invalid role ID");
  if (!isObject(req.body) || Object.keys(req.body).length !== 1 || typeof req.body.isActive !== "boolean") {
    return sendError(res, 400, "Submit only isActive as a boolean");
  }

  try {
    const { isActive } = req.body;
    const result = await Role.db.transaction(async (session) => {
      const role = await Role.findById(id).session(session);
      if (!role) return { status: 404, message: "Role not found" };
      if (!isActive) {
        if (role.isSystem && role.name === "Admin") {
          return { status: 400, message: "The Admin system role cannot be deactivated" };
        }
        if (await User.exists({ $or: [{ roleId: role._id }, { role: role.name }] }).session(session)) {
          return { status: 400, message: "This role cannot be deactivated while users are assigned to it" };
        }
      }

      // A competing assignment writes this role too, so a stale transaction must retry.
      const updatedRole = await Role.findByIdAndUpdate(
        id,
        { $set: { isActive }, $inc: { __v: 1 } },
        { session, returnDocument: "after" }
      );
      return { role: updatedRole };
    });
    if (!result.role) return sendError(res, result.status, result.message);
    return res.status(200).json({
      success: true, message: "Role status updated successfully", data: serializeRole(result.role),
    });
  } catch (error) {
    return sendRoleError(res, error, "Unable to update role status");
  }
}

module.exports = { getAllRoles, getRole, createRole, updateRole, updateRoleStatus };
