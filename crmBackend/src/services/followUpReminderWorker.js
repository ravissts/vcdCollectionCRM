const FollowUp = require("../models/FollowUp");
const { notifyFollowUpRecipients } = require("./notificationEvents");

function endOfDueDate(now, timeZone = process.env.NOTIFICATION_TIMEZONE || "Asia/Kolkata") {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type) => Number(parts.find((part) => part.type === type).value);
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day") + 1));
}

async function generateFollowUpReminders(now = new Date()) {
  const dueBefore = endOfDueDate(now);
  const followUps = FollowUp.find({ status: "Pending", followUpDate: { $lt: dueBefore } })
    .select("_id leadId followUpDate assignmentWorkspace").populate("leadId", "leadNumber customerName assignedSalesPerson assignmentWorkspace").lean().cursor();
  for await (const followUp of followUps) {
    await notifyFollowUpRecipients({
      eventKey: `follow-up-reminder:${followUp._id}`,
      title: "Follow-up Reminder",
      message: `Follow-up due for ${followUp.leadId?.customerName || "lead"}.`,
      recordType: "followUp",
      recordId: followUp._id,
      recordNumber: followUp.leadId?.leadNumber || "",
    }, followUp.leadId?.assignmentWorkspace && String(followUp.assignmentWorkspace || "") === String(followUp.leadId.assignmentWorkspace) ? followUp.leadId.assignedSalesPerson : null);
  }
}

function startFollowUpReminderWorker() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await generateFollowUpReminders(); }
    catch (error) { console.error("Follow-up reminder worker failed:", error.message); }
    finally { running = false; }
  };
  void run();
  const timer = setInterval(run, 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
module.exports = { endOfDueDate, generateFollowUpReminders, startFollowUpReminderWorker };
