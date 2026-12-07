
import { useEffect, useState } from "react";

import LeadsHeader from "../components/leads/LeadsHeader";
import LeadsTable from "../components/leads/LeadsTable";
import LeadForm from "../components/leads/LeadForm";
import LeadView from "../components/leads/LeadView";
import DeleteLeadModal from "../components/leads/DeleteLeadModal";
import BulkAssignLeadsModal from "../components/leads/BulkAssignLeadsModal";

import {
  getAllLeads,
  createLead,
  updateLead,
  bulkAssignLeads,
  deleteLead as deleteLeadAPI,
} from "../services/leadService";

function Leads({ user }) {
  const isSalesExecutive = user?.role === "Sales Executive";
  const canBulkAssign = user?.role === "Admin";
  const canManageLeads = !isSalesExecutive;

  const [leads, setLeads] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [viewLead, setViewLead] = useState(null);
  const [deleteLead, setDeleteLead] = useState(null);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkAssignmentIds, setBulkAssignmentIds] = useState(null);
  const [assignmentMessage, setAssignmentMessage] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Search and Filter States
  const [searchTerm, setSearchTerm] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [projectFilter, setProjectFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [budgetFilter, setBudgetFilter] = useState("All");

  const propertyTypes = [
    "Residential",
    "Commercial",
    "Office",
    "Villa",
    "Apartment",
    "Other",
  ];

  const budgetRanges = [
    { label: "Under ₹5 Lakh", value: "under5" },
    { label: "₹5–10 Lakh", value: "5to10" },
    { label: "₹10–25 Lakh", value: "10to25" },
    { label: "₹25–50 Lakh", value: "25to50" },
    { label: "₹50 Lakh–1 Crore", value: "50to100" },
    { label: "Above ₹1 Crore", value: "above100" },
  ];

  // Fetch Leads
  const fetchLeads = async () => {
    try {
      setError("");
      setLoading(true);

      const response = await getAllLeads();
      setLeads(response.data || []);
    } catch (error) {
      setError(error.message || "Unable to fetch leads");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  // Unique Dynamic Filter Options
  const getUniqueOptions = (field) => {
    return [
      ...new Set(
        leads
          .map((lead) => lead[field]?.trim())
          .filter(Boolean)
      ),
    ].sort();
  };

  // Search and Filter Logic
  const filteredLeads = leads.filter((lead) => {
    const search = searchTerm.trim().toLowerCase();

    const matchesSearch =
      !search ||
      lead.leadNumber?.toLowerCase().includes(search) ||
      lead.customerName?.toLowerCase().includes(search) ||
      lead.mobileNumber?.toLowerCase().includes(search);

    const matchesProperty =
      propertyFilter === "All" ||
      lead.propertyType === propertyFilter;

    const matchesStatus =
      statusFilter === "All" ||
      lead.leadStatus === statusFilter;

    const matchesPriority =
      priorityFilter === "All" ||
      lead.leadPriority === priorityFilter;

    const matchesProject =
      projectFilter === "All" ||
      lead.projectType === projectFilter;

    const matchesSource =
      sourceFilter === "All" ||
      lead.leadSource === sourceFilter;

    const budget = Number(lead.estimatedProjectBudget);
    let matchesBudget = true;

    if (budgetFilter !== "All") {
      if (budgetFilter === "under5") {
        matchesBudget = budget < 500000;
      } else if (budgetFilter === "5to10") {
        matchesBudget = budget >= 500000 && budget < 1000000;
      } else if (budgetFilter === "10to25") {
        matchesBudget = budget >= 1000000 && budget < 2500000;
      } else if (budgetFilter === "25to50") {
        matchesBudget = budget >= 2500000 && budget < 5000000;
      } else if (budgetFilter === "50to100") {
        matchesBudget = budget >= 5000000 && budget <= 10000000;
      } else if (budgetFilter === "above100") {
        matchesBudget = budget > 10000000;
      }
    }

    return (
      matchesSearch &&
      matchesProperty &&
      matchesStatus &&
      matchesPriority &&
      matchesProject &&
      matchesSource &&
      matchesBudget
    );
  });

  const visibleSelectedIds = filteredLeads
    .filter((lead) => selectedIds.has(lead._id))
    .map((lead) => lead._id);

  const changeSelection = (ids, checked) => {
    if (!canBulkAssign) return;

    setAssignmentMessage("");

    setSelectedIds((current) => {
      const next = new Set(current);

      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }

      return next;
    });
  };

  // Bulk Assignment - Admin Only
  const handleBulkAssignment = async (assigneeId) => {
    if (!canBulkAssign || !bulkAssignmentIds?.length) return;

    try {
      const { data } = await bulkAssignLeads(
        bulkAssignmentIds,
        assigneeId
      );

      const assignedIds = new Set(bulkAssignmentIds);

      setLeads((current) =>
        current.map((lead) =>
          assignedIds.has(lead._id)
            ? {
                ...lead,
                assignedSalesPerson: data.assignedSalesPerson,
              }
            : lead
        )
      );

      setSelectedIds(new Set());
      setBulkAssignmentIds(null);

      setAssignmentMessage(
        `${data.assignedCount} ${
          data.assignedCount === 1 ? "lead" : "leads"
        } assigned to ${data.assignedSalesPerson.name}.`
      );
    } catch (error) {
      setError(error.message || "Unable to assign leads");
    }
  };

  // Summary Counts
  const totalLeads = leads.length;

  const activeLeads = leads.filter(
    (lead) =>
      !["Converted", "Lost", "Closed", "Won"].includes(lead.leadStatus)
  ).length;

  const highPriorityLeads = leads.filter(
    (lead) => lead.leadPriority?.toLowerCase() === "high"
  ).length;

  const unassignedLeads = leads.filter(
    (lead) => !lead.assignedSalesPerson
  ).length;

  const newLeads = leads.filter(
    (lead) => lead.leadStatus === "New"
  ).length;

  const wonLeads = leads.filter(
    (lead) => ["Won", "Converted"].includes(lead.leadStatus)
  ).length;

  const lostLeads = leads.filter(
    (lead) => lead.leadStatus === "Lost"
  ).length;

  const hasActiveFilters =
    searchTerm ||
    propertyFilter !== "All" ||
    statusFilter !== "All" ||
    priorityFilter !== "All" ||
    projectFilter !== "All" ||
    sourceFilter !== "All" ||
    budgetFilter !== "All";

  // Clear Filters
  const handleClearFilters = () => {
    setSearchTerm("");
    setPropertyFilter("All");
    setStatusFilter("All");
    setPriorityFilter("All");
    setProjectFilter("All");
    setSourceFilter("All");
    setBudgetFilter("All");
  };

  // Add Lead - Admin / Existing Authorized Roles
  const handleAddLead = () => {
    if (!canManageLeads) return;

    setSelectedLead(null);
    setShowForm(true);
    setError("");
  };

  // Create or Update Lead Form
  const handleSubmitLead = async (formData) => {
    if (!canManageLeads) return;

    try {
      setSaving(true);
      setError("");

      if (selectedLead) {
        await updateLead(selectedLead._id, formData);
      } else {
        await createLead(formData);
      }

      await fetchLeads();

      setShowForm(false);
      setSelectedLead(null);
    } catch (error) {
      setError(error.message || "Unable to save lead");
    } finally {
      setSaving(false);
    }
  };

  // Edit Lead
  // Executive uses the restricted LeadView instead of full LeadForm.
  const handleEditLead = (lead) => {
    setError("");

    if (isSalesExecutive) {
      setViewLead(lead);
      return;
    }

    setViewLead(null);
    setSelectedLead(lead);
    setShowForm(true);
  };

  // Delete Lead - Admin / Existing Authorized Roles
  const handleDeleteLead = async () => {
    if (!canManageLeads || !deleteLead) return;

    try {
      setError("");

      await deleteLeadAPI(deleteLead._id);

      setDeleteLead(null);

      if (viewLead?._id === deleteLead._id) {
        setViewLead(null);
      }

      await fetchLeads();
    } catch (error) {
      setError(error.message || "Unable to delete lead");
    }
  };

  // View Lead
  const handleViewLead = (lead) => {
    setViewLead(lead);
  };

  // Update Lead from LeadView
  const handleUpdateViewedLead = async (id, changes) => {
    try {
      const { data } = await updateLead(id, changes);

      setLeads((current) =>
        current.map((lead) =>
          lead._id === id ? data : lead
        )
      );

      setViewLead((current) =>
        current?._id === id ? data : current
      );

      return data;
    } catch (error) {
      setError(error.message || "Unable to update lead");
      throw error;
    }
  };

  const filterButtonClass = (active) =>
    `px-3 py-1.5 rounded-full text-xs font-medium border transition-colors whitespace-nowrap ${
      active
        ? "bg-[#E9E1D1] border-[#D8C9A9] text-[#80683D]"
        : "bg-white border-[#E4E0D8] text-[#858078] hover:bg-[#FAF9F6]"
    }`;

  const selectClass =
    "h-8 rounded-md border border-[#E4E0D8] bg-white px-2 text-xs text-[#555149] outline-none focus:border-[#B99550]";

  return (
    <div className="space-y-4">
      {!showForm && (
        <LeadsHeader
          onAddLead={handleAddLead}
          isSalesExecutive={isSalesExecutive}
        />
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {!showForm && (
        <>
          {/* Summary Cards */}
          {isSalesExecutive ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: "My Leads", value: totalLeads },
                { label: "New Leads", value: newLeads },
                { label: "Won Leads", value: wonLeads },
                { label: "Lost Leads", value: lostLeads },
              ].map((item) => (
                <div
                  key={item.label}
                  className="bg-white border border-[#E4E0D8] rounded-lg px-4 py-3"
                >
                  <p className="text-xs text-[#858078]">
                    {item.label}
                  </p>
                  <h3 className="text-xl font-semibold text-[#252525] mt-1">
                    {item.value}
                  </h3>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white border border-[#E4E0D8] rounded-lg px-4 py-3">
                <p className="text-xs text-[#858078]">Total Leads</p>
                <h3 className="text-xl font-semibold text-[#252525] mt-1">
                  {totalLeads}
                </h3>
              </div>

              <div className="bg-white border border-[#E4E0D8] rounded-lg px-4 py-3">
                <p className="text-xs text-[#858078]">Active Leads</p>
                <h3 className="text-xl font-semibold text-[#252525] mt-1">
                  {activeLeads}
                </h3>
              </div>

              <div className="bg-white border border-[#E4E0D8] rounded-lg px-4 py-3">
                <p className="text-xs text-[#858078]">High Priority</p>
                <h3 className="text-xl font-semibold text-[#252525] mt-1">
                  {highPriorityLeads}
                </h3>
              </div>

              <div className="bg-white border border-[#E4E0D8] rounded-lg px-4 py-3">
                <p className="text-xs text-[#858078]">Unassigned Leads</p>
                <h3 className="text-xl font-semibold text-[#252525] mt-1">
                  {unassignedLeads}
                </h3>
              </div>
            </div>
          )}

          {/* Filters and Search */}
          <div className="bg-white border border-[#E4E0D8] rounded-lg p-3 space-y-3">
            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleClearFilters}
                className={filterButtonClass(!hasActiveFilters)}
              >
                All Leads
              </button>

              <button
                type="button"
                onClick={() => {
                  setPriorityFilter("High");
                  setStatusFilter("All");
                }}
                className={filterButtonClass(priorityFilter === "High")}
              >
                High Priority
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter("New");
                  setPriorityFilter("All");
                }}
                className={filterButtonClass(statusFilter === "New")}
              >
                New Leads
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter("Follow-up");
                  setPriorityFilter("All");
                }}
                className={filterButtonClass(statusFilter === "Follow-up")}
              >
                Follow-up
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter("Converted");
                  setPriorityFilter("All");
                }}
                className={filterButtonClass(statusFilter === "Converted")}
              >
                Converted
              </button>

              <div className="ml-auto flex items-center gap-2 flex-wrap">
                <span className="text-xs text-[#858078] whitespace-nowrap">
                  {filteredLeads.length} of {totalLeads}
                </span>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="text-xs font-medium text-[#A1844B] hover:text-[#80683D]"
                  >
                    Clear
                  </button>
                )}

                {canBulkAssign && (
                  <>
                    <span
                      className="text-xs text-[#555149]"
                      aria-live="polite"
                    >
                      {visibleSelectedIds.length} selected
                    </span>

                    <button
                      type="button"
                      disabled={loading || !visibleSelectedIds.length}
                      onClick={() =>
                        setBulkAssignmentIds(visibleSelectedIds)
                      }
                      className="rounded-md bg-[#24231F] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                    >
                      Assign Leads
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Search and Dropdown Filters */}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search lead, customer, mobile..."
                className="h-8 w-full sm:w-56 rounded-md border border-[#E4E0D8] bg-white px-3 text-xs text-[#252525] outline-none placeholder:text-[#A6A198] focus:border-[#B99550]"
              />

              <select
                value={propertyFilter}
                onChange={(e) => setPropertyFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">All Properties</option>
                {propertyTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>

              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">All Projects</option>
                {getUniqueOptions("projectType").map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">All Statuses</option>
                {getUniqueOptions("leadStatus").map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">All Priorities</option>
                {getUniqueOptions("leadPriority").map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>

              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">All Sources</option>
                {getUniqueOptions("leadSource").map((source) => (
                  <option key={source} value={source}>
                    {source}
                  </option>
                ))}
              </select>

              <select
                value={budgetFilter}
                onChange={(e) => setBudgetFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">All Budgets</option>
                {budgetRanges.map((range) => (
                  <option key={range.value} value={range.value}>
                    {range.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Leads Table */}
          {assignmentMessage && (
            <p
              role="status"
              className="rounded-lg border border-[#E4E0D8] bg-white px-4 py-2 text-sm text-[#555149]"
            >
              {assignmentMessage}
            </p>
          )}

          {loading ? (
            <div className="rounded-lg border border-[#E4E0D8] bg-white p-8 text-center text-sm text-[#858078]">
              Loading leads...
            </div>
          ) : (
            <LeadsTable
              leads={filteredLeads}
              onView={handleViewLead}
              onEdit={handleEditLead}
              onDelete={canManageLeads ? setDeleteLead : undefined}
              isSalesExecutive={isSalesExecutive}
              selection={
                canBulkAssign
                  ? {
                      ids: selectedIds,
                      count: visibleSelectedIds.length,
                      onChange: changeSelection,
                    }
                  : undefined
              }
            />
          )}
        </>
      )}

      {/* Full Lead Form - Admin / Existing Authorized Roles */}
      {showForm && canManageLeads && (
        <LeadForm
          key={selectedLead?._id || "new-lead"}
          initialData={selectedLead}
          onSubmit={handleSubmitLead}
          onCancel={() => {
            setShowForm(false);
            setSelectedLead(null);
          }}
          saving={saving}
        />
      )}

      {/* View / Role-based Edit */}
      {viewLead && (
        <LeadView
          key={viewLead._id}
          lead={viewLead}
          user={user}
          onClose={() => setViewLead(null)}
          onUpdate={handleUpdateViewedLead}
          statuses={getUniqueOptions("leadStatus")}
        />
      )}

      {/* Delete - hidden for Sales Executive */}
      {deleteLead && canManageLeads && (
        <DeleteLeadModal
          lead={deleteLead}
          onConfirm={handleDeleteLead}
          onCancel={() => setDeleteLead(null)}
        />
      )}

      {/* Bulk Assignment - Admin Only */}
      {bulkAssignmentIds && canBulkAssign && (
        <BulkAssignLeadsModal
          count={bulkAssignmentIds.length}
          onAssign={handleBulkAssignment}
          onClose={() => setBulkAssignmentIds(null)}
        />
      )}
    </div>
  );
}

export default Leads;
