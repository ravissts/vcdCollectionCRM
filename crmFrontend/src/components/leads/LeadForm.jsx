
import LeadFollowUps from "./LeadFollowUps";
import { leadValueLabel } from "./leadDisplay";
import { projectTypes, propertyTypes } from "./leadRequirementFields";
import leadStatuses from "./leadStatus";
import { useTranslation } from "react-i18next";

function LeadForm({
  initialData,
  user,
  onSubmit,
  onCancel,
  saving = false,
  assignees = [],
  assigneeLoading = false,
  assigneeError = "",
}) {
  const { t } = useTranslation();
  const projectType = initialData?.projectType || "";
  const legacyProjectType = projectType && !projectTypes.includes(projectType);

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
    <>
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
              <label htmlFor="lead-mobile-number" className={labelClass}>{t("leads.fields.mobileNumber")} *</label>
              <input
                id="lead-mobile-number"
                name="mobileNumber"
                type="tel"
                inputMode="numeric"
                pattern="[0-9]{10}"
                maxLength={10}
                defaultValue={initialData?.mobileNumber || ""}
                placeholder={t("leadForm.placeholders.mobileNumber")}
                aria-describedby="lead-mobile-help"
                onInput={(event) => { event.currentTarget.value = event.currentTarget.value.replace(/[^0-9]/g, "").slice(0, 10); event.currentTarget.setCustomValidity(""); }}
                onInvalid={(event) => event.currentTarget.setCustomValidity(t("leadForm.mobileValidation", { defaultValue: "Mobile number must contain exactly 10 digits" }))}
                className={inputClass}
                required
              />
              <p id="lead-mobile-help" className="mt-1 text-xs text-[#858078]">{t("leadForm.mobileValidation", { defaultValue: "Mobile number must contain exactly 10 digits" })}</p>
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
                {initialData?.propertyType && !propertyTypes.includes(initialData.propertyType) && (
                  <option value={initialData.propertyType} disabled>
                    {leadValueLabel(t, "propertyType", initialData.propertyType)}
                  </option>
                )}
                {propertyTypes.map((type) => (
                  <option key={type} value={type}>
                    {leadValueLabel(t, "propertyType", type)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="lead-form-project-type" className={labelClass}>{t("leads.fields.projectType")}</label>
              <select
                id="lead-form-project-type"
                name="projectType"
                defaultValue={projectType}
                className={inputClass}
              >
                <option value="" disabled>{t("common.select", { defaultValue: "Select Project Type" })}</option>
                {legacyProjectType && <option value={projectType} disabled>{projectType}</option>}
                {projectTypes.map((type) => <option key={type} value={type}>{leadValueLabel(t, "projectType", type)}</option>)}
              </select>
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
              <label htmlFor="lead-form-source" className={labelClass}>
                {t("leads.fields.leadSource")}
              </label>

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
                <select
                  id="lead-form-source"
                  name="leadSource"
                  defaultValue=""
                  className={inputClass}
                >
                  <option value="">{t("leadForm.selectLeadSource")}</option>
                  {["Website", "Facebook", "Insta", "Other"].map((source) => (
                    <option key={source} value={source}>
                      {t(`leadForm.sources.${source}`)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label htmlFor="lead-form-priority" className={labelClass}>
                {t("leads.fields.leadPriority")}
              </label>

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
                <select
                  id="lead-form-priority"
                  name="leadPriority"
                  defaultValue=""
                  className={inputClass}
                >
                  <option value="">{t("leadForm.selectLeadPriority")}</option>
                  {["Hot", "Cold", "Casual"].map((priority) => (
                    <option key={priority} value={priority}>
                      {leadValueLabel(t, "leadPriority", priority)}
                    </option>
                  ))}
                </select>
              )}
            </div>

           <div>
  <label className={labelClass}>
    {t("leads.fields.assignedSalesPerson")}
  </label>

  <select
    name="assignedSalesPerson"
    defaultValue={assignedSalesPerson}
    className={inputClass}
    disabled={assigneeLoading || assignees.length === 0}
  >
    <option value="">
      {assigneeLoading
        ? t("leads.loadingTeam")
        : t("leads.selectAssignee")}
    </option>

    {!assignees.some(
      (person) => person._id === assignedSalesPerson
    ) && assignedSalesPerson && (
      <option value={assignedSalesPerson}>
        {initialData?.assignedSalesPerson?.name || t("leadDrawer.currentAssignee")}
      </option>
    )}

    {assignees.map((person) => (
      <option key={person._id} value={person._id}>
        {person.name} ({leadValueLabel(t, "role", person.role)})
      </option>
    ))}
  </select>

  {assigneeError && (
    <p className="text-xs text-red-600 mt-1">
      {assigneeError}
    </p>
  )}
</div>

            {/* Lead Status Dropdown */}
            {initialData && <div>
              <label htmlFor="lead-form-status" className={labelClass}>
                {t("leads.fields.leadStatus")}
              </label>

              <select
                id="lead-form-status"
                name="leadStatus"
                defaultValue={initialData?.leadStatus || "New"}
                className={inputClass}
              >
                {leadStatuses.map((status) => (
                  <option key={status} value={status}>
                    {leadValueLabel(t, "leadStatus", status)}
                  </option>
                ))}
              </select>
            </div>}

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
              defaultValue=""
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
    {initialData && user?.role === "Admin" && <section className="mt-4 rounded-xl border border-[#E4E0D8] bg-white p-5" aria-label="Follow-ups"><LeadFollowUps lead={initialData} user={user} canManage /></section>}
    </>
  );
}

export default LeadForm;
