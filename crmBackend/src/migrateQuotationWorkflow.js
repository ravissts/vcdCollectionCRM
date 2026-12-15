const mongoose = require("mongoose");

function hasApprovalEvidence(item) {
  return item.approvalStatus === "Approved" || item.everApproved === true || Boolean(item.approvalHistory?.length || item.approvedBy || item.approvedAt);
}

async function main() {
  require("dotenv").config();
  const apply = process.argv.includes("--apply");
  if (apply && (!process.argv.includes("--backup-confirmed") || !process.argv.includes("--external-approval-reviewed"))) {
    throw new Error("Apply requires --backup-confirmed and --external-approval-reviewed");
  }
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required");
  await mongoose.connect(process.env.MONGO_URI);
  const collection = mongoose.connection.collection("quotations");
  const missingFilter = { $or: [{ approvalStatus: { $exists: false } }, { everApproved: { $exists: false } }, { approvalHistory: { $exists: false } }, { isDeleted: { $exists: false } }] };
  const candidates = await collection.find(missingFilter, { projection: { _id: 1, approvalStatus: 1, everApproved: 1, approvalHistory: 1, approvedBy: 1, approvedAt: 1 } }).toArray();
  const evidence = candidates.filter(hasApprovalEvidence);
  const inconsistent = await collection.countDocuments({ everApproved: { $ne: true }, $or: [{ approvalStatus: "Approved" }, { "approvalHistory.0": { $exists: true } }, { approvedBy: { $ne: null } }, { approvedAt: { $ne: null } }] });
  process.stdout.write(`Mode: ${apply ? "apply" : "dry-run"}; candidates: ${candidates.length}; approval evidence requiring manual review: ${evidence.length}; inconsistent approval flags: ${inconsistent}; sample IDs: ${candidates.slice(0, 5).map((item) => item._id).join(", ")}\n`);
  if (apply && (evidence.length || inconsistent)) throw new Error("Existing approval evidence requires manual reconciliation before migration");
  if (apply) {
    for (const [field, value] of Object.entries({ approvalStatus: "Pending", everApproved: false, approvalHistory: [], isDeleted: false })) {
      const result = await collection.updateMany({ [field]: { $exists: false }, approvalStatus: { $ne: "Approved" }, everApproved: { $ne: true }, "approvalHistory.0": { $exists: false }, approvedBy: null, approvedAt: null }, { $set: { [field]: value } });
      process.stdout.write(`${field}: ${result.modifiedCount} updated\n`);
    }
    const remaining = await collection.countDocuments(missingFilter);
    process.stdout.write(`Remaining records with missing fields: ${remaining}\n`);
  }
}

if (require.main === module) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
}

module.exports = { hasApprovalEvidence };
