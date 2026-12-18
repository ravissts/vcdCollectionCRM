const mongoose = require("mongoose");
const User = require("../models/User");
const Role = require("../models/Role");

async function loadAssignmentAccess(actorId, session = null) {
  if (!mongoose.isObjectIdOrHexString(actorId)) return null;
  const actor = await User.findOne({ _id: actorId, isActive: true }).select("role").session(session).lean();
  if (!actor) return null;
  if (actor.role === "Admin") return { id: actor._id, role: actor.role, admin: true, permissions: {} };
  const role = await Role.findOne({ name: actor.role, isActive: true }).select("permissions").session(session).lean();
  return { id: actor._id, role: actor.role, admin: false, permissions: role?.permissions || {} };
}

function assignmentPermission(access, key) {
  return Boolean(access && (access.admin || access.permissions?.[key] === true));
}

function assignmentChangePermission(previous, next) {
  const before = String(previous?._id ?? previous ?? "");
  const after = String(next?._id ?? next ?? "");
  if (before === after) return null;
  return before ? "leads:reassign" : "leads:assign";
}

async function assignmentScope(access, session = null) {
  if (access.admin) return {};
  if (access.role !== "Team Leader") return { assignedSalesPerson: access.id };
  const members = await User.find({ role: "Sales Executive", teamLeader: access.id }).select("_id").session(session).lean();
  return { assignedSalesPerson: { $in: [access.id, ...members.map((member) => member._id)] } };
}

module.exports = { loadAssignmentAccess, assignmentPermission, assignmentChangePermission, assignmentScope };
