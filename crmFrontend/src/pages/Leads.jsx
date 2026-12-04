
import { useEffect, useState } from "react";

import LeadsHeader from "../components/leads/LeadsHeader";
import LeadsTable from "../components/leads/LeadsTable";
import LeadForm from "../components/leads/LeadForm";
import LeadView from "../components/leads/LeadView";
import DeleteLeadModal from "../components/leads/DeleteLeadModal";

import {
  getAllLeads,
  createLead,
  updateLead,
  deleteLead as deleteLeadAPI,
} from "../services/leadService";

function Leads() {
  const [leads, setLeads] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [viewLead, setViewLead] = useState(null);
  const [deleteLead, setDeleteLead] = useState(null);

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

  // Summary Counts
  const totalLeads = leads.length;

  const activeLeads = leads.filter(
    (lead) =>
      !["Converted", "Lost", "Closed"].includes(lead.leadStatus)
  ).length;

  const highPriorityLeads = leads.filter(
    (lead) => lead.leadPriority?.toLowerCase() === "high"
  ).length;

  const unassignedLeads = leads.filter(
    (lead) => !lead.assignedSalesPerson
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

  // Add Lead
  const handleAddLead = () => {
    setSelectedLead(null);
    setShowForm(true);
    setError("");
  };

  // Create or Update Lead
  const handleSubmitLead = async (formData) => {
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
  const handleEditLead = (lead) => {
    setViewLead(null);
    setSelectedLead(lead);
    setShowForm(true);
    setError("");
  };

  // Delete Lead
  const handleDeleteLead = async () => {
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

  const handleUpdateViewedLead = async (id, changes) => {
    const { data } = await updateLead(id, changes);
    setLeads((current) => current.map((lead) => lead._id === id ? data : lead));
    setViewLead((current) => current?._id === id ? data : current);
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
        <LeadsHeader onAddLead={handleAddLead} />
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {!showForm && (
        <>
          {/* Summary Cards */}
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
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>

              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">All Projects</option>
                {getUniqueOptions("projectType").map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">All Statuses</option>
                {getUniqueOptions("leadStatus").map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">All Priorities</option>
                {getUniqueOptions("leadPriority").map((priority) => (
                  <option key={priority} value={priority}>{priority}</option>
                ))}
              </select>

              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">All Sources</option>
                {getUniqueOptions("leadSource").map((source) => (
                  <option key={source} value={source}>{source}</option>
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
          {loading ? (
            <div className="rounded-lg border border-[#E4E0D8] bg-white p-8 text-center text-sm text-[#858078]">
              Loading leads...
            </div>
          ) : (
            <LeadsTable
              leads={filteredLeads}
              onView={handleViewLead}
              onEdit={handleEditLead}
              onDelete={setDeleteLead}
            />
          )}
        </>
      )}

      {showForm && (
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

      {viewLead && (
        <LeadView
          key={viewLead._id}
          lead={viewLead}
          onClose={() => setViewLead(null)}
          onEdit={handleEditLead}
          onUpdate={handleUpdateViewedLead}
          statuses={getUniqueOptions("leadStatus")}
        />
      )}

      {deleteLead && (
        <DeleteLeadModal
          lead={deleteLead}
          onConfirm={handleDeleteLead}
          onCancel={() => setDeleteLead(null)}
        />
      )}
    </div>
  );
}

export default Leads;
