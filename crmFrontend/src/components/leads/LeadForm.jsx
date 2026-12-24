import { guardMobileInput } from "../mobileInput";

import LeadFollowUps from "./LeadFollowUps";
import { assigneeId, leadValueLabel } from "./leadDisplay";
import { projectTypes, propertyTypes } from "./leadRequirementFields";
import leadStatuses from "./leadStatus";
import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState } from "react";
import { leadErrorLabel } from "./leadDisplay";
import { focusFirstLeadError, validateLeadCreation } from "./leadCreationValidation";

function LeadForm({
  initialData,
  user,
  followUpAccess,
  canAssignLead = true,
  managementAccess = { updateRequirements: true, updateStatus: true, addNotes: true },
  onSubmit,
  onCancel,
  saving = false,
  assignees = [],
  assigneeLoading = false,
  assigneeError = "",
  existingLeads = [],
  creationError = null,
}) {
  const { t } = useTranslation();
  const formRef = useRef(null);
  const [validationErrors, setValidationErrors] = useState([]);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const projectType = initialData?.projectType || "";
  const legacyProjectType = projectType && !projectTypes.includes(projectType);

  const inputClass =
    `w-full px-3 ${initialData ? "py-2.5" : "py-1.5"} text-sm text-[#252525] bg-white border border-[#E4E0D8] rounded-lg outline-none focus:border-[#B99550] aria-[invalid=true]:border-red-600 aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-red-600 transition-colors`;

  const labelClass =
    `block text-sm font-medium text-[#555149] ${initialData ? "mb-2" : "mb-1"}`;

  useEffect(() => {
    if (initialData || !creationError) return;
    const message = creationError.message || "";
    const field = /alternate mobile number/i.test(message) ? "alternateContactNumber" : /mobile number/i.test(message) ? "mobileNumber" : /email address/i.test(message) ? "emailAddress" : "";
    const errors = [{ field, message: leadErrorLabel(t, creationError) }];
    setValidationErrors(errors); setSummaryOpen(true); focusFirstLeadError(formRef.current, errors);
  }, [creationError, initialData, t]);

  useEffect(() => {
    if (initialData || creationError || !formRef.current) return;
    setValidationErrors((current) => {
      if (!current.length) return current;
      const translated = validateLeadCreation(formRef.current.elements, existingLeads, t);
      return current.map((error) => translated.find((item) => item.field === error.field) || error);
    });
  }, [t]);

  useEffect(() => {
    if (initialData || !formRef.current) return;
    const form = formRef.current;
    for (const field of Array.from(form.elements)) {
      if (!field.name) continue;
      if (validationErrors.some((error) => error.field === field.name)) field.setAttribute("aria-invalid", "true");
      else field.removeAttribute("aria-invalid");
    }
  }, [validationErrors, initialData]);

  const filterMobile = (event) => {
    const field = event.currentTarget;
    field.value = field.value.replace(/[^0-9]/g, "");
    field.setCustomValidity("");
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    const form = event.currentTarget;
    if (!initialData) {
      const errors = validateLeadCreation(form.elements, existingLeads, t);
      if (errors.length) { setValidationErrors(errors); setSummaryOpen(true); focusFirstLeadError(form, errors); return; }
      setValidationErrors([]); setSummaryOpen(false);
    }
    const formData = new FormData(form);
    const leadData = Object.fromEntries(formData.entries());
    const translations = {};
    if (initialData && managementAccess.updateRequirements) {
      const translationFields = { sourceLanguage: "requirementDescriptionSourceLanguage", en: "requirementDescriptionEn", zhCN: "requirementDescriptionZhCN" };
      for (const [key, name] of Object.entries(translationFields)) {
        const value = leadData[name] || "";
        if (value !== (initialData.requirementDescriptionI18n?.[key] || "")) translations[key] = value;
        delete leadData[name];
      }
    }

    if (initialData && leadData.assignedSalesPerson === assignedSalesPerson) {
      delete leadData.assignedSalesPerson;
    }

    if (initialData && leadData.leadStatus === initialData.leadStatus) {
      delete leadData.leadStatus;
    }

    // Remove blank top-level values
    Object.keys(leadData).forEach((key) => {
      if (leadData[key].trim() === "") {
        delete leadData[key];
      }
    });

    if (Object.keys(translations).length) leadData.requirementDescriptionI18n = translations;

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

  const assignedSalesPerson = assigneeId(initialData?.assignedSalesPerson);
  const [selectedAssignee, setSelectedAssignee] = useState(assignedSalesPerson);
  useEffect(() => {
    setSelectedAssignee(assignedSalesPerson);
  }, [initialData?._id, assignedSalesPerson]);

  return (
    <>
    <form
      ref={formRef}
      noValidate={!initialData}
      onSubmit={handleSubmit}
      onInput={!initialData ? (event) => { const name = event.target.name; if (name && !validateLeadCreation(event.currentTarget.elements, existingLeads, t).some((error) => error.field === name)) setValidationErrors((current) => current.filter((error) => error.field !== name)); } : undefined}
      className="bg-white border border-[#E4E0D8] rounded-xl overflow-hidden"
    >
      {!initialData && summaryOpen && validationErrors.length > 0 && <div role="alert" className="fixed top-4 left-1/2 z-50 w-[min(92vw,32rem)] -translate-x-1/2 rounded-xl border border-red-200 bg-white p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3"><h3 className="font-semibold text-red-800">{t("leadForm.validation.title", { defaultValue: "Please check these fields" })}</h3><button type="button" onClick={() => { setSummaryOpen(false); focusFirstLeadError(formRef.current, validationErrors); }} aria-label={t("common.close", { defaultValue: "Close" })} className="text-red-800">×</button></div>
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-red-700">{validationErrors.map((error, index) => <li key={`${error.field}-${index}`}>{error.message}</li>)}</ul>
        <p className="mt-2 text-xs text-[#555149]">{validationErrors.some((error) => error.field) ? t("leadForm.validation.hint", { defaultValue: "Correct the highlighted fields and try again." }) : t("leadForm.validation.retry", { defaultValue: "Review the details and try again." })}</p>
      </div>}
      <div className={`${initialData ? "px-6 py-5" : "px-4 py-3 sm:px-5"} border-b border-[#E4E0D8]`}>
        <h2 className="text-lg font-semibold text-[#252525]">
          {t(initialData ? "leadForm.edit" : "leadForm.add")}
        </h2>

        <p className="text-sm text-[#858078] mt-1">
          {t(initialData ? "leadForm.editDescription" : "leadForm.addDescription")}
        </p>
      </div>

      <div className={initialData ? "p-6 space-y-7" : "p-4 space-y-4 sm:p-5"}>
        {/* Customer Information */}
        <section>
          <h3 className={`text-sm font-semibold text-[#252525] ${initialData ? "mb-4" : "mb-2"}`}>
            {t("leads.sections.customer")}
          </h3>

          <div className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 ${initialData ? "gap-5" : "gap-3"}`}>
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
                pattern="[0-9]{10,11}"
                maxLength={11}
                onBeforeInput={(event) => guardMobileInput(event, t("leadForm.mobileValidation"))}
                onPaste={(event) => guardMobileInput(event, t("leadForm.mobileValidation"))}
                defaultValue={initialData?.mobileNumber || ""}
                placeholder={t("leadForm.placeholders.mobileNumber")}
                aria-describedby="lead-mobile-help"
                onInput={filterMobile}
                onInvalid={(event) => event.currentTarget.setCustomValidity(t("leadForm.mobileValidation", { defaultValue: "Mobile number must contain 10 or 11 digits" }))}
                className={inputClass}
                required
              />
              <p id="lead-mobile-help" className="mt-1 text-xs text-[#858078]">{t("leadForm.mobileValidation", { defaultValue: "Mobile number must contain 10 or 11 digits" })}</p>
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
                inputMode="numeric"
                pattern="[0-9]{10,11}"
                maxLength={11}
                onBeforeInput={(event) => guardMobileInput(event, t("leadForm.validation.alternateMobile"))}
                onPaste={(event) => guardMobileInput(event, t("leadForm.validation.alternateMobile"))}
                onInput={filterMobile}
                onInvalid={(event) => event.currentTarget.setCustomValidity(t("leadForm.validation.alternateMobile", { defaultValue: "Alternate mobile number must contain 10 or 11 digits." }))}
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
          <h3 className={`text-sm font-semibold text-[#252525] ${initialData ? "mb-4" : "mb-2"}`}>
            {t("leads.sections.project")}
          </h3>

          <div className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 ${initialData ? "gap-5" : "gap-3"}`}>
            <div>
              <label className={labelClass}>{t("leads.fields.propertyType")}</label>
              <select
                name="propertyType"
                disabled={Boolean(initialData) && !managementAccess.updateRequirements}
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
                disabled={Boolean(initialData) && !managementAccess.updateRequirements}
                defaultValue={projectType}
                className={inputClass}
              >
                <option value="" disabled>{t("leadForm.selectProjectType")}</option>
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

          <div className={initialData ? "mt-5" : "mt-3"}>
            <label className={labelClass}>
              {t("leads.fields.requirementDescription")}
            </label>
            <textarea
              name="requirementDescription"
              disabled={Boolean(initialData) && !managementAccess.updateRequirements}
              rows={initialData ? 4 : 2}
              defaultValue={initialData?.requirementDescription || ""}
              placeholder={t("leadForm.placeholders.requirementDescription")}
              className={`${inputClass} resize-y`}
            />
            {initialData && managementAccess.updateRequirements && <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className={labelClass}>{t("leadForm.requirementEnglish")}<textarea name="requirementDescriptionEn" rows={2} defaultValue={initialData?.requirementDescriptionI18n?.en || ""} className={`${inputClass} resize-y`} /></label>
              <label className={labelClass}>{t("leadForm.requirementChinese")}<textarea name="requirementDescriptionZhCN" rows={2} defaultValue={initialData?.requirementDescriptionI18n?.zhCN || ""} className={`${inputClass} resize-y`} /></label>
              <label className={labelClass}>{t("leadForm.requirementSource")}<select name="requirementDescriptionSourceLanguage" defaultValue={initialData?.requirementDescriptionI18n?.sourceLanguage || ""} className={inputClass}><option value="">{t("leadForm.sourceUnknown")}</option><option value="en">English</option><option value="zh-CN">简体中文</option></select></label>
            </div>}
          </div>
        </section>

        {/* Lead Information */}
        <section>
          <h3 className={`text-sm font-semibold text-[#252525] ${initialData ? "mb-4" : "mb-2"}`}>
            {t("leads.sections.lead")}
          </h3>

          <div className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 ${initialData ? "gap-5" : "gap-3"}`}>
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

           {canAssignLead && <div>
  <label className={labelClass}>
    {t("leads.fields.assignedSalesPerson")}
  </label>

  <select
    name="assignedSalesPerson"
    {...(initialData
      ? { value: selectedAssignee, onChange: (event) => setSelectedAssignee(event.target.value) }
      : { defaultValue: "" })}
    className={inputClass}
    disabled={assigneeLoading || assignees.length === 0}
  >
    {!assignedSalesPerson && <option value="">
      {assigneeLoading
        ? t("leads.loadingTeam")
        : t("leads.selectAssignee")}
    </option>}

    {!assignees.some(
      (person) => assigneeId(person) === assignedSalesPerson
    ) && assignedSalesPerson && (
      <option value={assignedSalesPerson}>
        {initialData?.assignedSalesPerson?.name || t("leadDrawer.currentAssignee")}
      </option>
    )}

    {assignees.map((person) => (
      <option key={person._id} value={initialData ? assigneeId(person) : person._id}>
        {person.name} ({leadValueLabel(t, "role", person.role)})
      </option>
    ))}
  </select>

  {assigneeError && (
    <p className="text-xs text-red-600 mt-1">
      {leadErrorLabel(t, assigneeError)}
    </p>
  )}
</div>}

            {/* Lead Status Dropdown */}
            {initialData && managementAccess.updateStatus && <div>
              <label htmlFor="lead-form-status" className={labelClass}>
                {t("leads.fields.leadStatus")}
              </label>

              <select
                id="lead-form-status"
                name="leadStatus"
                defaultValue={initialData?.leadStatus || "New"}
                className={inputClass}
              >
                {initialData.leadStatus && !leadStatuses.includes(initialData.leadStatus) && (
                  <option value={initialData.leadStatus} disabled>{leadValueLabel(t, "leadStatus", initialData.leadStatus)}</option>
                )}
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

          {(!initialData || managementAccess.addNotes) && <div className={initialData ? "mt-5" : "mt-3"}>
            <label className={labelClass}>{t("leads.fields.remarks")}</label>
            <textarea
              name="remarks"
              rows={initialData ? 3 : 2}
              defaultValue=""
              placeholder={t("leadForm.placeholders.remarks")}
              className={`${inputClass} resize-y`}
            />
          </div>}
        </section>
      </div>

      {/* Footer */}
      <div className={`flex items-center justify-end gap-3 ${initialData ? "px-6 py-4" : "px-4 py-3 sm:px-5"} border-t border-[#E4E0D8] bg-[#FAF9F6]`}>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className={`${initialData ? "px-5 py-2.5" : "px-4 py-2"} text-sm font-medium text-[#555149] border border-[#E4E0D8] rounded-lg hover:bg-[#F3F0E7] disabled:opacity-50`}
        >
          {t("common.cancel")}
        </button>

        <button
          type="submit"
          disabled={saving}
          className={`${initialData ? "px-5 py-2.5" : "px-4 py-2"} text-sm font-medium text-white bg-[#24231F] rounded-lg hover:bg-[#302F2D] disabled:opacity-50`}
        >
          {t(saving ? "common.saving" : initialData ? "leadForm.update" : "leadForm.save")}
        </button>
      </div>
    </form>
    {initialData && user?.role === "Admin" && followUpAccess?.role === "Admin" && (followUpAccess.view || followUpAccess.create) && (
      <section className="mt-4 rounded-xl border border-[#E4E0D8] bg-white p-5" aria-label={t("navigation.followUps")}>
        <LeadFollowUps lead={initialData} user={user} canManage access={followUpAccess} />
      </section>
    )}
    </>
  );
}

export default LeadForm;
