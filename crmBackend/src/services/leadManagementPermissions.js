const { loadAssignmentAccess } = require("./leadAssignmentPermissions");

const managementKeys = {
  update: "leads:update",
  delete: "leads:delete",
  updateRequirements: "leads:updateRequirements",
  updateStatus: "leads:updateStatus",
  addNotes: "leads:addNotes",
  viewActivity: "leads:viewActivity",
};

async function loadLeadManagement(actorId) {
  const actor = await loadAssignmentAccess(actorId);
  if (!actor) return null;
  return { actor, permissions: Object.fromEntries(Object.entries(managementKeys).map(([name, key]) => [name, actor.admin || actor.permissions?.[key] === true])) };
}

module.exports = { loadLeadManagement, managementKeys };
