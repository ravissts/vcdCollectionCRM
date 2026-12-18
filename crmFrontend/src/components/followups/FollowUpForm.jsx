import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { followUpStatus, followUpType } from "./followUpUi";
import { localizeMaterialValidity } from "../materials/materialUi";
function FollowUpForm({
  leads = [],
  followUp = null,
  onSubmit,
  onCancel,
  saving = false,
  fixedLead = null,
  canScheduleSiteVisit = false,
}) {
  const { t } = useTranslation();
  const formRef = useRef(null);
  const [scheduleError, setScheduleError] = useState(false);
  useEffect(() => {
    for (const field of Array.from(formRef.current?.elements || [])) if (field.validity?.customError) localizeMaterialValidity(field, t);
  }, [t]);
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

    if (!canScheduleSiteVisit) {
      const isSiteVisit = followUp?.followUpType === "Site Visit" || followUpData.followUpType === "Site Visit";
      const changed = !isEditMode || ["followUpType", "followUpDate", "followUpTime", "nextFollowUpDate"].some((field) => {
        const before = field.toLowerCase().includes("date") ? formatDateForInput(followUp?.[field]) : followUp?.[field] || "";
        return before !== (followUpData[field] || "");
      }) || (followUpData.status === "Rescheduled" && followUp?.status !== "Rescheduled");
      if (isSiteVisit && changed) { setScheduleError(true); return; }
    }
    setScheduleError(false);

    onSubmit?.(followUpData);
  };

  const selectedLead = isEditMode ? followUp?.leadId : fixedLead;

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      onInvalid={(event) => localizeMaterialValidity(event.target, t)}
      onInput={(event) => event.target.setCustomValidity?.("")}
      className="bg-white border border-[#E4E0D8] rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-6 py-5 border-b border-[#E4E0D8]">
        <h2 className="text-lg font-semibold text-[#252525]">
          {t(isEditMode ? "followUpUi.edit" : "followUpUi.addNew")}
        </h2>

        <p className="text-sm text-[#858078] mt-1">
          {t(isEditMode ? "followUpUi.editDescription" : "followUpUi.addDescription")}
        </p>
      </div>

      <div className="p-6 space-y-7">

        {/* Lead Information */}
        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            {t("leads.sections.lead")}
          </h3>

          <div>
            <label className={labelClass}>
              {isEditMode || fixedLead ? t("followUpUi.selectedLead") : `${t("followUpUi.selectLead")} *`}
            </label>

            {isEditMode || fixedLead ? (
              <div className={`${inputClass} bg-[#F8F7F3]`}>
                <p className="font-medium">
                  {selectedLead?.leadNumber || t("followUpUi.lead")}
                  {" - "}
                  {selectedLead?.customerName || t("leads.fields.customer")}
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
                    {t("quotations.selectLead")}
                  </option>

                  {leads.map((lead) => (
                    <option key={lead._id} value={lead._id}>
                      {lead.leadNumber} - {lead.customerName} ({lead.mobileNumber})
                    </option>
                  ))}
                </select>

                {leads.length === 0 && (
                  <p className="text-xs text-[#A1844B] mt-2">
                    {t("quotations.noLeads")}
                  </p>
                )}
              </>
            )}
          </div>
        </section>

        {/* Follow-Up Details */}
        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            {t("followUpUi.details")}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">

            {/* Follow-Up Date */}
            <div>
              <label className={labelClass}>
                {t("followUpUi.date")} *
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
                {t("followUpUi.time")} *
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
                {t("followUpUi.typeLabel")} *
              </label>

              <select
                name="followUpType"
                className={inputClass}
                defaultValue={followUp?.followUpType || ""}
                required
              >
                <option value="" disabled>
                  {t("followUpUi.selectType")}
                </option>

                {["Call", "WhatsApp", "Email", "Meeting", "Site Visit"].map((type) => <option key={type} value={type} disabled={type === "Site Visit" && !canScheduleSiteVisit && followUp?.followUpType !== "Site Visit"}>{followUpType(t, type)}</option>)}
              </select>
            </div>

            {/* Next Follow-Up Date */}
            <div>
              <label className={labelClass}>
                {t("followUpUi.nextDate")}
              </label>

              <input
                name="nextFollowUpDate"
                type="date"
                className={inputClass}
                defaultValue={formatDateForInput(followUp?.nextFollowUpDate)}
              />

              <p className="text-xs text-[#858078] mt-1">
                {t("followUpUi.optional")}
              </p>
            </div>

            {/* Follow-up status is independent of lead status. */}
            {(isEditMode || fixedLead) && (
              <div>
                <label className={labelClass}>
                  {t("followUpUi.statusLabel")} *
                </label>

                <select
                  name="status"
                  className={inputClass}
                  defaultValue={followUp?.status || "Pending"}
                  disabled={!isEditMode}
                  required
                >
                  {["Pending", "Completed", "Rescheduled", "Missed"].map((status) => <option key={status} value={status}>{followUpStatus(t, status)}</option>)}
                </select>
                {!isEditMode && <p className="mt-1 text-xs text-[#858078]">{t("followUpUi.pendingHint")}</p>}
              </div>
            )}
          </div>

          {/* Discussion Notes */}
          <div className="mt-5">
            <label className={labelClass}>
              {t("followUpUi.notes")} *
            </label>

            <textarea
              name="discussionNotes"
              rows="4"
              className={`${inputClass} resize-y`}
              placeholder={t("followUpUi.notesPlaceholder")}
              defaultValue={followUp?.discussionNotes || ""}
              required
            />
          </div>
        </section>
      </div>

      {/* Footer */}
      {scheduleError && <p role="alert" className="px-6 pb-3 text-sm text-red-700">{t("followUpUi.siteVisitPermission")}</p>}
      <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#E4E0D8] bg-[#FAF9F6]">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="px-5 py-2.5 text-sm font-medium text-[#555149] border border-[#E4E0D8] rounded-lg hover:bg-[#F3F0E7] disabled:opacity-50"
        >
          {t("common.cancel")}
        </button>

        <button
          type="submit"
          disabled={saving || (!isEditMode && !fixedLead && leads.length === 0)}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#24231F] rounded-lg hover:bg-[#302F2D] disabled:opacity-50"
        >
          {saving ? t("common.saving") : t(isEditMode ? "followUpUi.update" : "followUpUi.save")}
        </button>
      </div>
    </form>
  );
}

export default FollowUpForm;
