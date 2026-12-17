const Lead = require("../models/Lead");
const LeadImportHistory = require("../models/LeadImportHistory");
const LeadActivity = require("../models/LeadActivity");
const notificationEvents = require("../services/notificationEvents");
const mongoose = require("mongoose");
const {
  createTemplate,
  normalizeMobile,
  readWorkbook,
} = require("../services/leadImportWorkbook");

let pendingImport = Promise.resolve();

async function saveRows(rows, summary, actorId) {
  await notificationEvents.ensureNotificationIndexes();
  const mobiles = new Set();
  const emails = new Set();
  const contacts = Lead.find().select("mobileNumber emailAddress -_id").lean().cursor();
  for await (const contact of contacts) {
    if (contact.mobileNumber) mobiles.add(normalizeMobile(contact.mobileNumber));
    if (contact.emailAddress) emails.add(contact.emailAddress.trim().toLowerCase());
  }

  let nextNumber = (await Lead.countDocuments()) + 1;
  for (const { row, lead, messages } of rows) {
    if (messages.length) {
      summary.failed++;
      summary.errors.push({ row, type: "invalid", messages });
      continue;
    }

    const { mobileNumber, emailAddress } = lead;
    const duplicates = [];
    if (mobiles.has(mobileNumber)) duplicates.push("Mobile Number already exists");
    if (emailAddress && emails.has(emailAddress)) duplicates.push("Email Address already exists");
    if (duplicates.length) {
      summary.duplicates++;
      summary.errors.push({ row, type: "duplicate", messages: duplicates });
      continue;
    }

    try {
      while (true) {
        lead.leadNumber = `LD-${String(nextNumber).padStart(5, "0")}`;
        try {
          await Lead.db.transaction(async (session) => {
            if (!lead.assignmentWorkspace) lead.assignmentWorkspace = new mongoose.Types.ObjectId();
            lead.leadStatus = lead.assignedSalesPerson ? "Assigned" : "New";
            await lead.save({ session });
            const events = [{ eventKey: `lead-created:${lead._id}`, title: "New Lead Created", message: `New lead ${lead.customerName} created.`, recordType: "lead", recordId: lead._id, recordNumber: lead.leadNumber }];
            if (lead.assignedSalesPerson) {
              const [assignmentActivity] = await LeadActivity.create([{ leadId: lead._id, assignmentWorkspace: lead.assignmentWorkspace, performedBy: actorId, action: "LEAD_ASSIGNED", changes: [{ field: "assignedSalesPerson", oldValue: null, newValue: String(lead.assignedSalesPerson) }], description: "Lead assigned at creation" }], { session });
              const [statusActivity] = await LeadActivity.create([{ leadId: lead._id, assignmentWorkspace: lead.assignmentWorkspace, performedBy: actorId, action: "LEAD_UPDATED", changes: [{ field: "leadStatus", oldValue: "New", newValue: "Assigned" }], description: "Lead status updated on assignment" }], { session });
              events.push({ eventKey: `lead-assignment:${assignmentActivity._id}`, title: "Lead Assigned", message: `Lead ${lead.customerName} assigned.`, recordType: "lead", recordId: lead._id, recordNumber: lead.leadNumber, assignmentWorkspace: lead.assignmentWorkspace });
              events.push({ eventKey: `lead-status:${statusActivity._id}`, title: "Lead Status Changed", message: `Lead ${lead.customerName} status changed to Assigned.`, recordType: "lead", recordId: lead._id, recordNumber: lead.leadNumber });
            }
            await notificationEvents.notifyAdminsInTransaction(events, session);
            if (lead.assignedSalesPerson) await notificationEvents.notifySalesExecutiveInTransaction(events.filter((event) => event.title === "Lead Assigned"), lead.assignedSalesPerson, session);
          });
          nextNumber++;
          break;
        } catch (error) {
          if (error.code !== 11000 || !error.keyPattern?.leadNumber) throw error;
          nextNumber++;
        }
      }
      mobiles.add(mobileNumber);
      if (emailAddress) emails.add(emailAddress);
      summary.imported++;
    } catch (error) {
      console.error("Lead import row save failed:", { row, code: error.code });
      summary.failed++;
      summary.errors.push({ row, type: "save_error", messages: ["Could not save lead"] });
    }
  }
}

const importLeads = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: "Upload an Excel file in the file field" });
  }

  let rows;
  try {
    rows = await readWorkbook(req.file.buffer);
    if (!rows.length) throw new Error("The first worksheet contains no data rows");
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }

  const summary = { totalRows: rows.length, imported: 0, failed: 0, duplicates: 0, errors: [] };
  // A queued import checks for duplicates after the preceding import has saved its leads.
  const importJob = pendingImport.then(() => saveRows(rows, summary, req.user.id));
  pendingImport = importJob.catch(() => {});

  try {
    await importJob;
  } catch (error) {
    console.error("Lead import could not load existing leads:", error);
    return res.status(500).json({ success: false, message: "Could not check existing leads" });
  }

  try {
    const { errors, ...counts } = summary;
    const history = await LeadImportHistory.create({
      fileName: req.file.originalname,
      importedBy: req.user.id,
      ...counts,
      rowErrors: errors,
    });
    return res.status(200).json({
      success: true,
      message: "Lead import completed",
      data: { ...summary, importId: history.id, importedAt: history.createdAt },
    });
  } catch (error) {
    console.error("Lead import history save failed:", error);
    return res.status(500).json({
      success: false,
      message: "Lead processing completed, but import history could not be saved",
      data: summary,
    });
  }
};

const downloadTemplate = (req, res) => {
  const template = createTemplate();
  return res.attachment("lead-import-template.xlsx").send(template);
};

const getImportHistory = async (req, res) => {
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 20);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isInteger(limit)
    || limit < 1 || limit > 100 || !Number.isSafeInteger((page - 1) * limit)) {
    return res.status(400).json({ success: false, message: "Use page >= 1 and a limit from 1 to 100" });
  }

  try {
    const [data, total] = await Promise.all([
      LeadImportHistory.find()
        .select("-rowErrors -__v")
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      LeadImportHistory.countDocuments(),
    ]);
    return res.status(200).json({ success: true, page, limit, total, data });
  } catch (error) {
    console.error("Lead import history lookup failed:", error);
    return res.status(500).json({ success: false, message: "Could not load import history" });
  }
};

module.exports = { importLeads, downloadTemplate, getImportHistory };
