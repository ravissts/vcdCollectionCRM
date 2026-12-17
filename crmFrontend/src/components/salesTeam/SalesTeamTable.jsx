
function SalesTeamTable({
  users = [],
  onView,
  onEdit,
  onDelete,
  onToggleStatus,
  updatingStatusId,
  loggedInUserId,
  teamLeaderRowNavigation = false,
}) {
  const columns = [
    "Employee Name",
    "Email",
    "Mobile",
    "Department",
    "Role",
    "Status",
    "Actions",
  ];

  return (
    <div className="bg-white border border-[#E4E0D8] rounded-lg overflow-hidden">
      {/* Compact Table Header */}
      <div className="px-4 py-2.5 border-b border-[#E4E0D8]">
        <h2 className="text-sm font-semibold text-[#252525]">
          All Team Members
        </h2>

        <p className="text-xs text-[#858078] mt-0.5">
          View and manage your sales team members.
        </p>
      </div>

      {/* Compact Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left">
          <thead className="bg-[#F3F0E7]">
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  className="px-3 py-2.5 text-[11px] font-semibold text-[#555149] whitespace-nowrap"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E4E0D8]">
            {users.length > 0 ? (
              users.map((user) => {
                const isCurrentUser = user._id === loggedInUserId;
                const isUpdating = updatingStatusId === user._id;
                const canOpenRow = teamLeaderRowNavigation && user.role === "Sales Executive";

                return (
                  <tr
                    key={user._id}
                    tabIndex={canOpenRow ? 0 : undefined}
                    aria-label={canOpenRow ? `View ${user.name || "Sales Executive"} details` : undefined}
                    onClick={canOpenRow ? () => onView?.(user) : undefined}
                    onKeyDown={canOpenRow ? (event) => {
                      if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                        event.preventDefault();
                        onView?.(user);
                      }
                    } : undefined}
                    className={`hover:bg-[#FAF9F6] transition-colors ${canOpenRow ? "cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B99550]" : ""}`}
                  >
                    <td className="px-3 py-2.5 text-xs font-medium text-[#252525] whitespace-nowrap">
                      {user.name || "-"}
                    </td>

                    <td className="px-3 py-2.5 text-xs text-[#555149]">
                      {user.email || "-"}
                    </td>

                    <td className="px-3 py-2.5 text-xs text-[#555149] whitespace-nowrap">
                      {user.mobile || "-"}
                    </td>

                    <td className="px-3 py-2.5 text-xs text-[#555149]">
                      {user.department || "-"}
                    </td>

                    <td className="px-3 py-2.5 text-xs text-[#555149] whitespace-nowrap">
                      {user.role || "-"}
                    </td>

                    {/* Status Dropdown */}
                    <td className="px-3 py-2.5">
                      <select
                        value={user.isActive ? "Active" : "Inactive"}
                        onChange={() => onToggleStatus?.(user)}
                        onClick={(event) => event.stopPropagation()}
                        disabled={isCurrentUser || isUpdating}
                        title={
                          isCurrentUser
                            ? "You cannot change your own status"
                            : "Change member status"
                        }
                        className={`px-2 py-1 rounded-full text-[10px] font-medium border outline-none cursor-pointer ${
                          user.isActive
                            ? "bg-[#E9E1D1] text-[#80683D] border-[#D8C9A9]"
                            : "bg-[#F3F0E7] text-[#858078] border-[#E4E0D8]"
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                      </select>

                      {isUpdating && (
                        <span className="ml-1 text-[10px] text-[#858078]">
                          Updating...
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5 text-xs whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(event) => { event.stopPropagation(); onView?.(user); }}
                          className="text-[#555149] hover:text-[#A1844B] font-medium"
                        >
                          View
                        </button>

                        <button
                          type="button"
                          onClick={(event) => { event.stopPropagation(); onEdit?.(user); }}
                          className="text-[#555149] hover:text-[#A1844B] font-medium"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={(event) => { event.stopPropagation(); onDelete?.(user); }}
                          className="text-[#858078] hover:text-[#252525] font-medium"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-3 py-8 text-center text-xs text-[#858078]"
                >
                  No team members found. Clear filters or add a new team member.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default SalesTeamTable;
