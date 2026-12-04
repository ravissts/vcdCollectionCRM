
function LeadsTable({
  leads = [],
  onView,
  onEdit,
  onDelete,
}) {
  const columns = [
    "Lead ID",
    "Customer",
    "Mobile Number",
    "Property Type",
    "Project Type",
    "Budget",
    "Assigned Sales Person",
    "Lead Status",
    "Enquiry Date",
    "Actions",
  ];

  return (
    <div className="bg-white border border-[#E4E0D8] rounded-xl overflow-hidden">
      {/* Table Header */}
      <div className="px-5 py-4 border-b border-[#E4E0D8]">
        <h2 className="text-base font-semibold text-[#252525]">
          All Leads
        </h2>
        <p className="text-xs text-[#858078] mt-1">
          View and manage your customer enquiries.
        </p>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1200px] text-left">
          <thead className="bg-[#F3F0E7]">
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  className="px-4 py-3 text-xs font-semibold text-[#555149] whitespace-nowrap"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E4E0D8]">
            {leads.length > 0 ? (
              leads.map((lead) => (
                <tr
                  key={lead._id || lead.leadNumber}
                  onClick={() => onView?.(lead)}
                  className="cursor-pointer hover:bg-[#FAF9F6] transition-colors"
                >
                  <td className="px-4 py-4 text-sm font-medium text-[#252525]">
                    {lead.leadNumber || "-"}
                  </td>

                  <td className="px-4 py-4 text-sm text-[#252525]">
                    {lead.customerName || "-"}
                  </td>

                  <td className="px-4 py-4 text-sm text-[#555149]">
                    {lead.mobileNumber || "-"}
                  </td>

                  <td className="px-4 py-4 text-sm text-[#555149]">
                    {lead.propertyType || "-"}
                  </td>

                  <td className="px-4 py-4 text-sm text-[#555149]">
                    {lead.projectType || "-"}
                  </td>

                  <td className="px-4 py-4 text-sm text-[#555149]">
                    {lead.estimatedProjectBudget ?? "-"}
                  </td>

                  <td className="px-4 py-4 text-sm text-[#555149]">
                    {lead.assignedSalesPerson?.name || "-"}
                  </td>

                  <td className="px-4 py-4 text-sm text-[#555149]">
                    {lead.leadStatus || "-"}
                  </td>

                  <td className="px-4 py-4 text-sm text-[#555149]">
                    {lead.enquiryDate
                      ? new Date(lead.enquiryDate).toLocaleDateString("en-IN")
                      : "-"}
                  </td>

                  <td className="px-4 py-4">
                    <div className="flex items-center gap-3 text-sm whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => onView?.(lead)}
                        className="text-[#555149] hover:text-[#A1844B]"
                      >
                        View
                      </button>

                      <button
                        type="button"
                        onClick={() => onEdit?.(lead)}
                        className="text-[#555149] hover:text-[#A1844B]"
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete?.(lead)}
                        className="text-[#858078] hover:text-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-5 py-12 text-center"
                >
                  <p className="text-sm font-medium text-[#555149]">
                    No leads available yet.
                  </p>

                  <p className="text-xs text-[#858078] mt-1">
                    Your leads will appear here once added.
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default LeadsTable;
