
function FollowUpForm({
  leads = [],
  followUp = null,
  onSubmit,
  onCancel,
  saving = false,
  fixedLead = null,
}) {
  const isEditMode = Boolean(followUp);

  const inputClass =
    "w-full px-3 py-2.5 text-sm text-[#252525] bg-white border border-[#E4E0D8] rounded-lg outline-none focus:border-[#B99550] transition-colors";

  const labelClass =
    "block text-sm font-medium text-[#555149] mb-2";

  // Date ko HTML date input ke format mein convert karna
  const formatDateForInput = (date) => {
    if (!date) return "";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "";

    const year = parsedDate.getFullYear();
    const month = String(parsedDate.getMonth() + 1).padStart(2, "0");
    const day = String(parsedDate.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const followUpData = Object.fromEntries(formData.entries());

    Object.keys(followUpData).forEach((key) => {
      if (followUpData[key].trim() === "") {
        delete followUpData[key];
      }
    });

    if (fixedLead && !isEditMode) followUpData.leadId = fixedLead._id;
    if (fixedLead && isEditMode && !formData.get("nextFollowUpDate")) followUpData.nextFollowUpDate = null;

    // Edit mode mein leadId update nahi karna hai.
    if (isEditMode) {
      delete followUpData.leadId;
    }

    onSubmit?.(followUpData);
  };

  const selectedLead = isEditMode ? followUp?.leadId : fixedLead;

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-[#E4E0D8] rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-6 py-5 border-b border-[#E4E0D8]">
        <h2 className="text-lg font-semibold text-[#252525]">
          {isEditMode ? "Edit Follow-Up" : "Add New Follow-Up"}
        </h2>

        <p className="text-sm text-[#858078] mt-1">
          {isEditMode
            ? "Update customer interaction and follow-up details."
            : "Enter customer interaction and follow-up details."}
        </p>
      </div>

      <div className="p-6 space-y-7">

        {/* Lead Information */}
        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            Lead Information
          </h3>

          <div>
            <label className={labelClass}>
              {isEditMode || fixedLead ? "Selected Lead" : "Select Lead *"}
            </label>

            {isEditMode || fixedLead ? (
              <div className={`${inputClass} bg-[#F8F7F3]`}>
                <p className="font-medium">
                  {selectedLead?.leadNumber || "Lead"}
                  {" - "}
                  {selectedLead?.customerName || "Customer"}
                </p>

                {selectedLead?.mobileNumber && (
                  <p className="text-xs text-[#858078] mt-1">
                    {selectedLead.mobileNumber}
                  </p>
                )}
              </div>
            ) : (
              <>
                <select
                  name="leadId"
                  className={inputClass}
                  required
                  defaultValue=""
                >
                  <option value="" disabled>
                    Select assigned lead
                  </option>

                  {leads.map((lead) => (
                    <option key={lead._id} value={lead._id}>
                      {lead.leadNumber} - {lead.customerName} ({lead.mobileNumber})
                    </option>
                  ))}
                </select>

                {leads.length === 0 && (
                  <p className="text-xs text-[#A1844B] mt-2">
                    No assigned leads available.
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        {/* Follow-Up Details */}
        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            Follow-Up Details
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">

            {/* Follow-Up Date */}
            <div>
              <label className={labelClass}>
                Follow-Up Date *
              </label>

              <input
                name="followUpDate"
                type="date"
                className={inputClass}
                defaultValue={formatDateForInput(followUp?.followUpDate)}
                required
              />
            </div>

            {/* Follow-Up Time */}
            <div>
              <label className={labelClass}>
                Follow-Up Time *
              </label>

              <input
                name="followUpTime"
                type="time"
                className={inputClass}
                defaultValue={followUp?.followUpTime || ""}
                required
              />
            </div>

            {/* Follow-Up Type */}
            <div>
              <label className={labelClass}>
                Follow-Up Type *
              </label>

              <select
                name="followUpType"
                className={inputClass}
                defaultValue={followUp?.followUpType || ""}
                required
              >
                <option value="" disabled>
                  Select follow-up type
                </option>

                <option value="Call">Call</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Email">Email</option>
                <option value="Meeting">Meeting</option>
                <option value="Site Visit">Site Visit</option>
              </select>
            </div>

            {/* Next Follow-Up Date */}
            <div>
              <label className={labelClass}>
                Next Follow-Up Date
              </label>

              <input
                name="nextFollowUpDate"
                type="date"
                className={inputClass}
                defaultValue={formatDateForInput(followUp?.nextFollowUpDate)}
              />

              <p className="text-xs text-[#858078] mt-1">
                Optional
              </p>
            </div>

            {/* Follow-up status is independent of lead status. */}
            {(isEditMode || fixedLead) && (
              <div>
                <label className={labelClass}>
                  Follow-Up Status *
                </label>

                <select
                  name="status"
                  className={inputClass}
                  defaultValue={followUp?.status || "Pending"}
                  disabled={!isEditMode}
                  required
                >
                  <option value="Pending">Pending</option>
                  <option value="Completed">Completed</option>
                  <option value="Rescheduled">Rescheduled</option>
                  <option value="Missed">Missed</option>
                </select>
                {!isEditMode && <p className="mt-1 text-xs text-[#858078]">New follow-ups start as Pending. You can change the status after saving.</p>}
              </div>
            )}
          </div>

          {/* Discussion Notes */}
          <div className="mt-5">
            <label className={labelClass}>
              Discussion Notes *
            </label>

            <textarea
              name="discussionNotes"
              rows="4"
              className={`${inputClass} resize-y`}
              placeholder="Describe the customer discussion..."
              defaultValue={followUp?.discussionNotes || ""}
              required
            />
          </div>
        </section>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#E4E0D8] bg-[#FAF9F6]">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="px-5 py-2.5 text-sm font-medium text-[#555149] border border-[#E4E0D8] rounded-lg hover:bg-[#F3F0E7] disabled:opacity-50"
        >
          Cancel
        </button>

        <button
          type="submit"
          disabled={saving || (!isEditMode && !fixedLead && leads.length === 0)}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#24231F] rounded-lg hover:bg-[#302F2D] disabled:opacity-50"
        >
          {saving
            ? "Saving..."
            : isEditMode
              ? "Update Follow-Up"
              : "Save Follow-Up"}
        </button>
      </div>
    </form>
  );
}

export default FollowUpForm;
