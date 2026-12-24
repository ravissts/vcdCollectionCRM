const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  eventKey: { type: String, required: true },
  title: { type: String, required: true, trim: true },
  message: { type: String, required: true, trim: true },
  recordType: { type: String, enum: ["lead", "followUp", "quotation", "user"], required: true },
  recordId: { type: mongoose.Schema.Types.ObjectId, required: true },
  assignmentWorkspace: { type: mongoose.Schema.Types.ObjectId, default: null },
  recordNumber: { type: String, default: "" },
  readAt: { type: Date, default: null },
  deletedAt: { type: Date, default: null },
}, { timestamps: true });

notificationSchema.index({ recipient: 1, eventKey: 1 }, { unique: true });
notificationSchema.index({ recipient: 1, deletedAt: 1, createdAt: -1 });
module.exports = mongoose.model("Notification", notificationSchema);
