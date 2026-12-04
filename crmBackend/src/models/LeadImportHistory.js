const mongoose = require("mongoose");

const rowErrorSchema = new mongoose.Schema({
  row: Number,
  type: { type: String, enum: ["invalid", "duplicate", "save_error"] },
  messages: [String],
}, { _id: false });

const leadImportHistorySchema = new mongoose.Schema({
  fileName: { type: String, required: true },
  importedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  totalRows: { type: Number, required: true },
  imported: { type: Number, required: true },
  failed: { type: Number, required: true },
  duplicates: { type: Number, required: true },
  rowErrors: [rowErrorSchema],
}, { timestamps: true });

leadImportHistorySchema.index({ createdAt: -1, _id: -1 });

module.exports = mongoose.model("LeadImportHistory", leadImportHistorySchema);
