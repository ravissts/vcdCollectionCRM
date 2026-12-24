import { leadLocale, leadValueLabel } from "./leadDisplay";
import { useTranslation } from "react-i18next";
function LeadsTable({
  leads = [],
  onView,
  onViewAssignee,
  onEdit,
  onDelete,
  canEditLead,
  canDeleteLead,
  selection,
}) {
  const { t, i18n } = useTranslation();
  const locale = leadLocale(i18n);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 20 });
  const selectableLeads = selection ? leads.filter((lead) => !selection.canSelect || selection.canSelect(lead)) : [];
  const allSelected = selectableLeads.length > 0 && selection?.count === selectableLeads.length;
  const columns = [
    "leads.fields.leadNumber",
    "leads.fields.customer",
    "leads.fields.mobileNumber",
    "leads.fields.projectType",
    "leads.budget",
    "leads.fields.assignedSalesPerson",
    "leads.fields.leadStatus",
    "common.actions",
  ];

  return (
    <div className="bg-white border border-[#E4E0D8] rounded-xl overflow-hidden">
      {/* Table Header */}
      <div className="px-5 py-4 border-b border-[#E4E0D8]">
        <h2 className="text-base font-semibold text-[#252525]">
          {t("leads.all")}
        </h2>
        <p className="text-xs text-[#858078] mt-1">
          {t("leads.tableDescription")}
        </p>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[850px] text-left">
          <thead className="bg-[#F3F0E7]">
            <tr>
              {selection && (
                <th scope="col" className="w-10 pl-4">
                  <input
                    type="checkbox"
                    aria-label={t("leads.selectAll")}
                    checked={allSelected}
                    disabled={!selectableLeads.length}
                    ref={(checkbox) => {
                      if (checkbox) checkbox.indeterminate = selection.count > 0 && !allSelected;
                    }}
                    onChange={(event) => selection.onChange(selectableLeads.map((lead) => lead._id), event.target.checked)}
                    className="size-4 align-middle accent-[#A1844B]"
                  />
                </th>
              )}
              {columns.map((column) => (
                <th
                  key={column}
                  className="px-3 py-3 text-xs font-semibold text-[#555149] whitespace-nowrap"
                >
                  {t(column)}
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
                  {selection && (
                    <td className="pl-4" onClick={(event) => event.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={t("leads.selectRow", { lead: lead.leadNumber || lead.customerName })}
                        checked={selection.ids.has(lead._id)}
                        disabled={selection.canSelect ? !selection.canSelect(lead) : false}
                        onChange={(event) => selection.onChange([lead._id], event.target.checked)}
                        className="size-4 align-middle accent-[#A1844B]"
                      />
                    </td>
                  )}
                  <td className="px-3 py-3 text-sm font-medium text-[#252525]">
                    {lead.leadNumber || "-"}
                  </td>

                  <td className="px-3 py-3 text-sm text-[#252525]">
                    {lead.customerName || "-"}
                  </td>

                  <td className="px-3 py-3 text-sm text-[#555149]">
                    {lead.mobileNumber || "-"}
                  </td>

                  <td className="px-3 py-3 text-sm text-[#555149]">
                    {leadValueLabel(t, "projectType", lead.projectType) || "-"}
                  </td>

                  <td className="px-3 py-3 text-sm text-[#555149]">
                    {lead.estimatedProjectBudget == null ? "-" : number.format(lead.estimatedProjectBudget)}
                  </td>

                  <td className="px-3 py-3 text-sm text-[#555149]">
                    {onViewAssignee && lead.assignedSalesPerson?.role === "Sales Executive" && lead.assignedSalesPerson._id && lead.assignedSalesPerson.name ? (
                      <button
                        type="button"
                        className="cursor-pointer text-left underline underline-offset-2 hover:text-[#80683D]"
                        onClick={(event) => {
                          event.stopPropagation();
                          onViewAssignee(lead.assignedSalesPerson._id);
                        }}
                      >
                        {lead.assignedSalesPerson.name}
                      </button>
                    ) : (lead.assignedSalesPerson?.name || "-")}
                  </td>

                  <td className="px-3 py-3 text-sm text-[#555149]">
                    {leadValueLabel(t, "leadStatus", lead.leadStatus) || "-"}
                  </td>

                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3 text-sm whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => onView?.(lead)}
                        className="text-[#555149] hover:text-[#A1844B]"
                      >
                        {t("common.view")}
                      </button>

                      {onEdit && (!canEditLead || canEditLead(lead)) && (
                        <button
                          type="button"
                          onClick={() => onEdit(lead)}
                          className="text-[#555149] hover:text-[#A1844B]"
                        >
                          {t("common.edit")}
                        </button>
                      )}

                      {onDelete && (!canDeleteLead || canDeleteLead(lead)) && (
                        <button
                          type="button"
                          onClick={() => onDelete(lead)}
                          className="text-[#858078] hover:text-red-700"
                        >
                          {t("common.delete")}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length + Number(Boolean(selection))}
                  className="px-5 py-12 text-center"
                >
                  <p className="text-sm font-medium text-[#555149]">
                    {t("leads.empty")}
                  </p>

                  <p className="text-xs text-[#858078] mt-1">
                    {t("leads.emptyDescription")}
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
