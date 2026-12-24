const mongoose = require("mongoose");
const User = require("../models/User");
const Role = require("../models/Role");

async function loadLeadVisibility(actorId) {
  if (!mongoose.isObjectIdOrHexString(actorId)) return null;
  const actor = await User.findOne({ _id: actorId, isActive: true }).select("role teamLeader").lean();
  if (!actor) return null;
  if (actor.role === "Admin") return { actor, all: true, team: true, assigned: true, assigneeIds: [] };
  const role = await Role.findOne({ name: actor.role, isActive: true }).select("permissions").lean();
  const p = role?.permissions || {};
  const all = p["leads:viewAll"] === true;
  const team = p["leads:viewTeam"] === true;
  const assigned = p["leads:viewAssigned"] === true;
  const ids = assigned ? [actor._id] : [];
  if (team && !all) {
    const leaderId = actor.role === "Team Leader" ? actor._id : actor.teamLeader;
    if (leaderId) {
      const members = await User.find({ role: "Sales Executive", teamLeader: leaderId }).select("_id").lean();
      ids.push(...members.map((member) => member._id));
    }
  }
  return { actor, all, team, assigned, assigneeIds: [...new Map(ids.map(id => [String(id), id])).values()] };
}

function leadVisibilityFilter(visibility) {
  if (visibility?.all) return {};
  const ids = visibility?.assigneeIds || [];
  return { $expr: { $in: [{ $convert: { input: "$assignedSalesPerson", to: "objectId", onError: null, onNull: null } }, ids] } };
}

module.exports = { loadLeadVisibility, leadVisibilityFilter };
