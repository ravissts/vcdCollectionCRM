import { leadValueLabel } from "./leadDisplay";
import { useTranslation } from "react-i18next";
function LeadForm({ initialData, onSubmit, onCancel, saving = false }) {
  const { t } = useTranslation();
  const inputClass =
    "w-full px-3 py-2.5 text-sm text-[#252525] bg-white border border-[#E4E0D8] rounded-lg outline-none focus:border-[#B99550] transition-colors";

  const labelClass =
    "block text-sm font-medium text-[#555149] mb-2";

  const handleSubmit = (event) => {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);
    const leadData = Object.fromEntries(formData.entries());

    // Remove blank top-level values
    Object.keys(leadData).forEach((key) => {
      if (leadData[key].trim() === "") {
        delete leadData[key];
      }
    });

    // Convert numeric fields
    if (leadData.estimatedProjectBudget !== undefined) {
      leadData.estimatedProjectBudget = Number(
        leadData.estimatedProjectBudget
      );
    }

    onSubmit?.(leadData);
  };

  const formatDate = (date) => {
    if (!date) return "";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "";

    return parsedDate.toISOString().split("T")[0];
  };

  const assignedSalesPerson =
    typeof initialData?.assignedSalesPerson === "object"
      ? initialData.assignedSalesPerson?._id || ""
      : initialData?.assignedSalesPerson || "";

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-[#E4E0D8] rounded-xl overflow-hidden"
    >
      <div className="px-6 py-5 border-b border-[#E4E0D8]">
        <h2 className="text-lg font-semibold text-[#252525]">
          {t(initialData ? "leadForm.edit" : "leadForm.add")}
        </h2>

        <p className="text-sm text-[#858078] mt-1">
          {t(initialData ? "leadForm.editDescription" : "leadForm.addDescription")}
        </p>
      </div>

      <div className="p-6 space-y-7">
        {/* Customer Information */}
        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            {t("leads.sections.customer")}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            <div>
              <label className={labelClass}>{t("leads.fields.customerName")} *</label>
              <input
                name="customerName"
                type="text"
                defaultValue={initialData?.customerName || ""}
                placeholder={t("leadForm.placeholders.customerName")}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>{t("leads.fields.mobileNumber")} *</label>
              <input
                name="mobileNumber"
                type="tel"
                defaultValue={initialData?.mobileNumber || ""}
                placeholder={t("leadForm.placeholders.mobileNumber")}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>{t("leads.fields.emailAddress")}</label>
              <input
                name="emailAddress"
                type="email"
                defaultValue={initialData?.emailAddress || ""}
                placeholder={t("leadForm.placeholders.emailAddress")}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>{t("leads.fields.alternateContactNumber")}</label>
              <input
                name="alternateContactNumber"
                type="tel"
                defaultValue={initialData?.alternateContactNumber || ""}
                placeholder={t("leadForm.placeholders.alternateContactNumber")}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>{t("leads.fields.city")}</label>
              <input
                name="city"
                type="text"
                defaultValue={initialData?.city || ""}
                placeholder={t("leadForm.placeholders.city")}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Project Information */}
        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            {t("leads.sections.project")}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            <div>
              <label className={labelClass}>{t("leads.fields.propertyType")}</label>
              <select
                name="propertyType"
                defaultValue={initialData?.propertyType || ""}
                className={inputClass}
              >
                <option value="">{t("leadForm.selectProperty")}</option>
                {[
                  "Residential",
                  "Commercial",
                  "Office",
                  "Villa",
                  "Apartment",
                  "Other",
                ].map((type) => (
                  <option key={type} value={type}>
                    {leadValueLabel(t, "propertyType", type)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>{t("leads.fields.projectType")}</label>
              <input
                name="projectType"
                type="text"
                defaultValue={initialData?.projectType || ""}
                placeholder={t("leadForm.placeholders.projectType")}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>{t("leads.fields.estimatedProjectBudget")}</label>
              <input
                name="estimatedProjectBudget"
                type="number"
                min="0"
                defaultValue={initialData?.estimatedProjectBudget ?? ""}
                placeholder={t("leadForm.placeholders.estimatedProjectBudget")}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>{t("leads.fields.expectedStartDate")}</label>
              <input
                name="expectedStartDate"
                type="date"
                defaultValue={formatDate(initialData?.expectedStartDate)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="mt-5">
            <label className={labelClass}>
              {t("leads.fields.requirementDescription")}
            </label>
            <textarea
              name="requirementDescription"
              rows="4"
              defaultValue={initialData?.requirementDescription || ""}
              placeholder={t("leadForm.placeholders.requirementDescription")}
              className={`${inputClass} resize-y`}
            />
          </div>
        </section>

        {/* Lead Information */}
        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            {t("leads.sections.lead")}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            <div>
              <label htmlFor="lead-form-source" className={labelClass}>{t("leads.fields.leadSource")}</label>
              {initialData ? (
                <input
                  id="lead-form-source"
                  name="leadSource"
                  type="text"
                  defaultValue={initialData.leadSource || ""}
                  placeholder={t("leadForm.placeholders.leadSource")}
                  className={inputClass}
                />
              ) : (
                <select id="lead-form-source" name="leadSource" defaultValue="" className={inputClass}>
                  <option value="">{t("leadForm.selectLeadSource")}</option>
                  {["Website", "Facebook", "Insta", "Other"].map((source) => (
                    <option key={source} value={source}>{t(`leadForm.sources.${source}`)}</option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label htmlFor="lead-form-priority" className={labelClass}>{t("leads.fields.leadPriority")}</label>
              {initialData ? (
                <input
                  id="lead-form-priority"
                  name="leadPriority"
                  type="text"
                  defaultValue={initialData.leadPriority || ""}
                  placeholder={t("leadForm.placeholders.leadPriority")}
                  className={inputClass}
                />
              ) : (
                <select id="lead-form-priority" name="leadPriority" defaultValue="" className={inputClass}>
                  <option value="">{t("leadForm.selectLeadPriority")}</option>
                  {["Hot", "Cold", "Casual"].map((priority) => (
                    <option key={priority} value={priority}>{leadValueLabel(t, "leadPriority", priority)}</option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className={labelClass}>{t("leads.fields.assignedSalesPerson")}</label>
              <input
                name="assignedSalesPerson"
                type="text"
                defaultValue={assignedSalesPerson}
                placeholder={t("leadForm.placeholders.assignedSalesPerson")}
                className={inputClass}
              />
              <p className="text-xs text-[#858078] mt-1">
                {t("leadForm.unconfiguredAssignee")}
              </p>
            </div>

            <div>
              <label className={labelClass}>{t("leads.fields.leadStatus")}</label>
              <input
                name="leadStatus"
                type="text"
                defaultValue={initialData?.leadStatus || ""}
                placeholder={t("leadForm.placeholders.leadStatus")}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>{t("leads.fields.enquiryDate")}</label>
              <input
                name="enquiryDate"
                type="date"
                defaultValue={formatDate(initialData?.enquiryDate)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="mt-5">
            <label className={labelClass}>{t("leads.fields.remarks")}</label>
            <textarea
              name="remarks"
              rows="3"
              defaultValue={initialData?.remarks || ""}
              placeholder={t("leadForm.placeholders.remarks")}
              className={`${inputClass} resize-y`}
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
          {t("common.cancel")}
        </button>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#24231F] rounded-lg hover:bg-[#302F2D] disabled:opacity-50"
        >
          {t(saving ? "common.saving" : initialData ? "leadForm.update" : "leadForm.save")}
        </button>
      </div>
    </form>
  );
}

export default LeadForm;
