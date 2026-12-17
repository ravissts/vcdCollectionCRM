import { useState } from "react";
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
  const [role, setRole] = useState(initialData?.role || "");
  const [validationError, setValidationError] = useState("");
  const inputClass =
    "w-full px-3 py-2.5 text-sm text-[#252525] bg-white border border-[#E4E0D8] rounded-lg outline-none focus:border-[#B99550] transition-colors";

  const labelClass =
    "block text-sm font-medium text-[#555149] mb-2";

  const handleSubmit = (event) => {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const userData = Object.fromEntries(formData.entries());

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
      onSubmit={handleSubmit}
      className="bg-white border border-[#E4E0D8] rounded-xl overflow-hidden"
    >
      <div className="px-6 py-5 border-b border-[#E4E0D8]">
        <h2 className="text-lg font-semibold text-[#252525]">
          {initialData ? "Edit Team Member" : "Add New Team Member"}
        </h2>

        <p className="text-sm text-[#858078] mt-1">
          {initialData
            ? "Update employee details."
            : "Enter new team member details."}
        </p>
      </div>

      <div className="p-6 space-y-7">
        {validationError && <p role="alert" className="text-sm text-red-700">{validationError}</p>}
        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            Employee Information
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            <div>
              <label className={labelClass}>Employee Name *</label>
              <input
                name="name"
                type="text"
                defaultValue={initialData?.name || ""}
                placeholder="Enter employee name"
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Email Address *</label>
              <input
                name="email"
                type="email"
                defaultValue={initialData?.email || ""}
                placeholder="Enter email address"
                className={inputClass}
                required
              />
            </div>

              <div>
                <label className={labelClass}>Password{initialData ? " (optional)" : " *"}</label>
                <input
                  name="password"
                  type="password"
                  placeholder={initialData ? "Leave blank to keep current password" : "Enter password"}
                  minLength="8"
                  className={inputClass}
                  required={!initialData}
                  autoComplete="new-password"
                />
              </div>

            <div>
              <label className={labelClass}>Mobile Number</label>
              <input
                name="mobile"
                type="tel"
                defaultValue={initialData?.mobile || ""}
                placeholder="Enter mobile number"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Department</label>
              <input
                name="department"
                type="text"
                defaultValue={initialData?.department || ""}
                placeholder="Enter department"
                className={inputClass}
              />
            </div>
          </div>
        </section>

        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            Role & Status
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            <div>
              <label className={labelClass}>Role *</label>
              <select
                name="role"
                value={role}
                onChange={(event) => setRole(event.target.value)}
                className={inputClass}
                required
              >
                <option value="">Select role</option>
                <option value="Admin">Admin</option>
                <option value="Team Leader">Team Leader</option>
                <option value="Sales Executive">Sales Executive</option>
              </select>
            </div>

            {canAssignTeamLeader && role === "Sales Executive" && <div>
              <label className={labelClass} htmlFor="team-leader">Team Leader</label>
              <select id="team-leader" name="teamLeader" className={inputClass} defaultValue={initialData?.teamLeader?._id || initialData?.teamLeader || ""}>
                <option value="">Unassigned</option>
                {teamLeaders.map((leader) => <option key={leader._id} value={leader._id}>{leader.name}{!leader.isActive ? " (Inactive)" : ""}</option>)}
              </select>
            </div>}

            <div>
              <label className={labelClass}>Status</label>
              <select
                name="isActive"
                defaultValue={
                  initialData?.isActive === false ? "false" : "true"
                }
                className={inputClass}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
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
          Cancel
        </button>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#24231F] rounded-lg hover:bg-[#302F2D] disabled:opacity-50"
        >
          {saving
            ? "Saving..."
            : initialData
              ? "Update Member"
              : "Save Member"}
        </button>
      </div>
    </form>
  );
}

export default SalesTeamForm;
