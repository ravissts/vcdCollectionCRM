
function LeadForm({ initialData, onSubmit, onCancel, saving = false }) {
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
          {initialData ? "Edit Lead" : "Add New Lead"}
        </h2>

        <p className="text-sm text-[#858078] mt-1">
          {initialData
            ? "Update customer and project details."
            : "Enter customer and project details."}
        </p>
      </div>

      <div className="p-6 space-y-7">
        {/* Customer Information */}
        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            Customer Information
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            <div>
              <label className={labelClass}>Customer Name *</label>
              <input
                name="customerName"
                type="text"
                defaultValue={initialData?.customerName || ""}
                placeholder="Enter customer name"
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Mobile Number *</label>
              <input
                name="mobileNumber"
                type="tel"
                defaultValue={initialData?.mobileNumber || ""}
                placeholder="Enter mobile number"
                className={inputClass}
                required
              />
            </div>

            <div>
              <label className={labelClass}>Email Address</label>
              <input
                name="emailAddress"
                type="email"
                defaultValue={initialData?.emailAddress || ""}
                placeholder="Enter email address"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Alternate Contact Number</label>
              <input
                name="alternateContactNumber"
                type="tel"
                defaultValue={initialData?.alternateContactNumber || ""}
                placeholder="Enter alternate number"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Location / City</label>
              <input
                name="city"
                type="text"
                defaultValue={initialData?.city || ""}
                placeholder="Enter city"
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Project Information */}
        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            Project Information
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            <div>
              <label className={labelClass}>Property Type</label>
              <select
                name="propertyType"
                defaultValue={initialData?.propertyType || ""}
                className={inputClass}
              >
                <option value="">Select property type</option>
                {[
                  "Residential",
                  "Commercial",
                  "Office",
                  "Villa",
                  "Apartment",
                  "Other",
                ].map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Project Type</label>
              <input
                name="projectType"
                type="text"
                defaultValue={initialData?.projectType || ""}
                placeholder="Enter project type"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Estimated Project Budget</label>
              <input
                name="estimatedProjectBudget"
                type="number"
                min="0"
                defaultValue={initialData?.estimatedProjectBudget ?? ""}
                placeholder="Enter estimated budget"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Expected Start Date</label>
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
              Requirement / Description
            </label>
            <textarea
              name="requirementDescription"
              rows="4"
              defaultValue={initialData?.requirementDescription || ""}
              placeholder="Describe customer project requirements..."
              className={`${inputClass} resize-y`}
            />
          </div>
        </section>

        {/* Lead Information */}
        <section>
          <h3 className="text-sm font-semibold text-[#252525] mb-4">
            Lead Information
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            <div>
              <label className={labelClass}>Lead Source</label>
              <input
                name="leadSource"
                type="text"
                defaultValue={initialData?.leadSource || ""}
                placeholder="Enter lead source"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Lead Priority</label>
              <input
                name="leadPriority"
                type="text"
                defaultValue={initialData?.leadPriority || ""}
                placeholder="Enter lead priority"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Assigned Sales Person</label>
              <input
                name="assignedSalesPerson"
                type="text"
                defaultValue={assignedSalesPerson}
                placeholder="Leave blank for now"
                className={inputClass}
              />
              <p className="text-xs text-[#858078] mt-1">
                Leave blank until salesperson selection is configured.
              </p>
            </div>

            <div>
              <label className={labelClass}>Lead Status</label>
              <input
                name="leadStatus"
                type="text"
                defaultValue={initialData?.leadStatus || ""}
                placeholder="Enter lead status"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Date of Enquiry</label>
              <input
                name="enquiryDate"
                type="date"
                defaultValue={formatDate(initialData?.enquiryDate)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="mt-5">
            <label className={labelClass}>Remarks / Notes</label>
            <textarea
              name="remarks"
              rows="3"
              defaultValue={initialData?.remarks || ""}
              placeholder="Enter remarks or additional notes..."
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
              ? "Update Lead"
              : "Save Lead"}
        </button>
      </div>
    </form>
  );
}

export default LeadForm;
