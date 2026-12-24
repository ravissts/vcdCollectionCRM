import { guardMobileInput } from "../mobileInput";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { duplicateMemberMessage } from "./memberDuplicateValidation";


function SalesTeamForm({
  initialData,
  onSubmit,
  onCancel,
  saving = false,
  teamLeaders = [],
  canAssignTeamLeader = false,
  users = [],
}) {
  const { t } = useTranslation();
  const formRef = useRef(null);
  const [role, setRole] = useState(initialData?.role || "");
  const [validationError, setValidationError] = useState("");
  const inputClass =
    "w-full px-3 py-2.5 text-sm text-[#252525] bg-white border border-[#E4E0D8] rounded-lg outline-none focus:border-[#B99550] transition-colors";

  const labelClass =
    "block text-sm font-medium text-[#555149] mb-2";

  const localizeValidity = (field) => {
    const mobileError = field.name === "mobile" && field.validity.customError;
    field.setCustomValidity("");
    if (field.validity.valueMissing) field.setCustomValidity(t("teamUi.validation.required"));
    else if ((field.validity.typeMismatch || field.validity.patternMismatch) && field.type === "email") field.setCustomValidity(t("teamUi.validation.email"));
    else if (field.name === "mobile" && (field.validity.patternMismatch || mobileError)) field.setCustomValidity(t("teamUi.validation.mobile"));
    else if (field.validity.tooShort && field.name === "password") field.setCustomValidity(t("teamUi.validation.password"));
  };

  useEffect(() => {
    for (const field of Array.from(formRef.current?.elements || [])) {
      if (field.validity?.customError) localizeValidity(field);
    }
  }, [t]);

  const handleSubmit = (event) => {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const userData = Object.fromEntries(formData.entries());

    if (!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)+$/.test(userData.email.trim()) || userData.email.trim().split("@")[0].includes("..")) { setValidationError("Please enter a valid email address."); return; }
    const duplicate = duplicateMemberMessage(users, userData, initialData?._id);
    if (duplicate) { setValidationError(duplicate); return; }
    setValidationError("");

    Object.keys(userData).forEach((key) => {
      if (key !== "teamLeader" && userData[key].trim() === "") {
        delete userData[key];
      }
    });

    userData.isActive = userData.isActive === "true";
    if (canAssignTeamLeader && role === "Sales Executive") userData.teamLeader = userData.teamLeader || null;

    onSubmit?.(userData);
  };

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      onInvalid={(event) => localizeValidity(event.target)}
      onInput={(event) => event.target.setCustomValidity?.("")}
      className="bg-white border border-[#E4E0D8] rounded-xl overflow-hidden"
    >
      <div className="px-6 py-5 border-b border-[#E4E0D8]">
        <h2 className="text-lg font-semibold text-[#252525]">
          {t(initialData ? "teamUi.Edit Team Member" : "teamUi.Add New Team Member")}
        </h2>

        <p className="text-sm text-[#858078] mt-1">
          {t(initialData ? "teamUi.updateDescription" : "teamUi.addDescription")}
        </p>
      </div>

      <div className="p-6 space-y-7">
        {validationError && <p role="alert" className="text-sm text-red-700">{t("teamUi.messages", { returnObjects: true })[validationError] || validationError}</p>}
        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            {t("teamUi.Employee Information")}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            <div>
              <label className={labelClass}>{t("teamUi.Employee Name")} *</label>
              <input
                name="name"
                type="text"
                defaultValue={initialData?.name || ""}
                placeholder={t("teamUi.Enter employee name")}
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>{t("teamUi.Email Address")} *</label>
              <input
                name="email"
                type="email"
                pattern="[^\s@]+@[^\s@.]+(\.[^\s@.]+)+"
                defaultValue={initialData?.email || ""}
                placeholder={t("teamUi.Enter email address")}
                className={inputClass}
                required
              />
            </div>

              <div>
                <label className={labelClass}>{t("teamUi.Password")}{initialData ? ` (${t("teamUi.optional")})` : " *"}</label>
                <input
                  name="password"
                  type="password"
                  placeholder={t(initialData ? "teamUi.Leave blank to keep current password" : "teamUi.Enter password")}
                  minLength="8"
                  className={inputClass}
                  required={!initialData}
                  autoComplete="new-password"
                />
              </div>

            <div>
              <label className={labelClass}>{t("teamUi.Mobile Number")}</label>
              <input
                name="mobile"
                type="tel"
                inputMode="numeric"
                maxLength={11}
                onBeforeInput={(event) => guardMobileInput(event, t("teamUi.validation.mobile"))}
                onPaste={(event) => guardMobileInput(event, t("teamUi.validation.mobile"))}
                pattern="[0-9]{10,11}"
                onInput={(event) => { event.currentTarget.value = event.currentTarget.value.replace(/[^0-9]/g, ""); }}
                defaultValue={initialData?.mobile || ""}
                placeholder={t("teamUi.Enter mobile number")}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>{t("teamUi.Department")}</label>
              <input
                name="department"
                type="text"
                defaultValue={initialData?.department || ""}
                placeholder={t("teamUi.Enter department")}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            {t("teamUi.Role & Status")}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            <div>
              <label className={labelClass}>{t("teamUi.Role")} *</label>
              <select
                name="role"
                value={role}
                onChange={(event) => setRole(event.target.value)}
                className={inputClass}
                required
              >
                <option value="">{t("teamUi.Select role")}</option>
                <option value="Admin">{t("roles.Admin")}</option>
                <option value="Team Leader">{t("roles.Team Leader")}</option>
                <option value="Sales Executive">{t("roles.Sales Executive")}</option>
              </select>
            </div>

            {canAssignTeamLeader && role === "Sales Executive" && <div>
              <label className={labelClass} htmlFor="team-leader">{t("roles.Team Leader")}</label>
              <select id="team-leader" name="teamLeader" className={inputClass} defaultValue={initialData?.teamLeader?._id || initialData?.teamLeader || ""}>
                <option value="">{t("teamUi.Unassigned")}</option>
                {teamLeaders.map((leader) => <option key={leader._id} value={leader._id}>{leader.name}{!leader.isActive ? ` (${t("teamUi.Inactive")})` : ""}</option>)}
              </select>
            </div>}

            <div>
              <label className={labelClass}>{t("teamUi.Status")}</label>
              <select
                name="isActive"
                defaultValue={
                  initialData?.isActive === false ? "false" : "true"
                }
                className={inputClass}
              >
                <option value="true">{t("teamUi.Active")}</option>
                <option value="false">{t("teamUi.Inactive")}</option>
              </select>
            </div>
          </div>
        </section>
      </div>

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
          {saving ? t("common.saving") : t(initialData ? "teamUi.Update Member" : "teamUi.Save Member")}
        </button>
      </div>
    </form>
  );
}

export default SalesTeamForm;
