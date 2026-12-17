const mongoose = require("mongoose");
const QuotationCounter = require("./QuotationCounter");

const nonNegativeNumber = {
  type: Number,
  required: true,
  min: 0,
  validate: { validator: Number.isFinite, message: "Value must be a finite number" },
};

const quotationItemSchema = new mongoose.Schema({
  materialId: { type: mongoose.Schema.Types.ObjectId, ref: "Material", required: true },
  materialName: { type: String, required: true, trim: true },
  materialCategory: { type: String, required: true, trim: true },
  brandName: { type: String, trim: true },
  specifications: { type: Map, of: mongoose.Schema.Types.Mixed, default: () => ({}) },
  unitOfMeasurement: { type: String, required: true, trim: true },
  measurementValues: { type: Map, of: Number, default: undefined },
  measurementSnapshot: { type: mongoose.Schema.Types.Mixed, default: undefined },
  quantity: { ...nonNegativeNumber, min: [Number.MIN_VALUE, "Quantity must be greater than zero"] },
  estimatedRate: { ...nonNegativeNumber },
  estimatedAmount: { ...nonNegativeNumber },
  gstRate: { ...nonNegativeNumber },
  allocatedDiscount: { ...nonNegativeNumber, default: 0 },
  taxableAmount: { ...nonNegativeNumber },
  gstAmount: { ...nonNegativeNumber },
});

const quotationApprovalSchema = new mongoose.Schema({
  approver: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  approverName: { type: String, required: true, trim: true },
  approvedAt: { type: Date, required: true },
  revision: { type: Number, min: 1 },
  status: { type: String, required: true, enum: ["Approved"] },
}, { _id: false });

const quotationSchema = new mongoose.Schema(
  {
    quotationId: { type: String, unique: true, immutable: true },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", required: true, index: true },
    assignmentWorkspace: { type: mongoose.Schema.Types.ObjectId, default: null },
    customerName: { type: String, required: true, trim: true },
    projectType: { type: String, trim: true },
    requirement: { type: String, trim: true },
    estimatedArea: { type: Number, min: 0, validate: { validator: Number.isFinite, message: "Value must be a finite number" } },
    items: {
      type: [quotationItemSchema],
      required: true,
      validate: { validator: (items) => Array.isArray(items) && items.length > 0, message: "At least one material item is required" },
    },
    subtotal: { ...nonNegativeNumber },
    discountAmount: { ...nonNegativeNumber, default: 0 },
    totalGst: { ...nonNegativeNumber },
    additionalCharges: { ...nonNegativeNumber, default: 0 },
    totalEstimatedCost: { ...nonNegativeNumber },
    salespersonRemarks: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    approvalStatus: { type: String, enum: ["Pending", "Approved", "Rejected"], required: true, default: "Pending" },
    rejectionReason: { type: String, trim: true, default: null },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    rejectedAt: { type: Date, default: null },
    everApproved: { type: Boolean, required: true, default: false },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
    approvalHistory: { type: [quotationApprovalSchema], default: () => [] },
    isDeleted: { type: Boolean, required: true, default: false },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

quotationSchema.pre("save", async function () {
  if (this.isNew) {
    const counter = await QuotationCounter.findOneAndUpdate(
      { _id: "quotationId" },
      { $inc: { sequence: 1 } },
      { upsert: true, returnDocument: "after", session: this.$session() }
    );
    this.quotationId = `QT-${String(counter.sequence).padStart(5, "0")}`;
  }
});

module.exports = mongoose.model("Quotation", quotationSchema);
