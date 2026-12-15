const mongoose = require("mongoose");

const quotationCounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  sequence: { type: Number, default: 0 },
}, { versionKey: false });

module.exports = mongoose.model("QuotationCounter", quotationCounterSchema);
