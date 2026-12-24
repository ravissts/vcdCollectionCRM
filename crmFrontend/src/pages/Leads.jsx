
import { leadErrorLabel, leadLocale, leadValueLabel } from "../components/leads/leadDisplay";
import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";

import LeadsHeader from "../components/leads/LeadsHeader";
import LeadsTable from "../components/leads/LeadsTable";
import LeadForm from "../components/leads/LeadForm";
import { duplicateLeadMessage } from "../components/leads/leadDuplicateValidation";
import LeadView from "../components/leads/LeadView";
import DeleteLeadModal from "../components/leads/DeleteLeadModal";
import BulkAssignLeadsModal from "../components/leads/BulkAssignLeadsModal";
import leadStatuses from "../components/leads/leadStatus";
import { isTeamMemberNewStatus } from "../components/leads/leadStatusRules";
import { propertyTypes } from "../components/leads/leadRequirementFields";

import AdminMemberDrawer from "../components/salesTeam/AdminMemberDrawer";
import SalesTeamView from "../components/salesTeam/SalesTeamView";
import { getAllUsers, getLeadAssignees } from "../services/userService";
import { mayChangeAssignment } from "../components/leads/assignmentPermissions";
import { hasLeadVisibility } from "../components/leads/leadVisibility";

import {
  getAllLeads,
  getAssignmentPermissions,
  getLeadVisibility,
  getLeadManagementPermissions,
  getLeadCreatePermission,
  getSingleLead,
  createLead,
  updateLead,
  updateLeadFromDrawer,
  bulkAssignLeads,
  deleteLead as deleteLeadAPI,
} from "../services/leadService";

function Leads({ user, followUpAccess, initialStatusFilter = "All", notificationRecord }) {
  const { t, i18n } = useTranslation();
  const isSalesExecutive = user?.role === "Sales Executive";
  const isTeamMember = isSalesExecutive || user?.role === "Team Leader";
  const [assignmentAccess, setAssignmentAccess] = useState({ assign: false, reassign: false, bulkAssign: false });
  const canBulkAssign = assignmentAccess.bulkAssign && (assignmentAccess.assign || assignmentAccess.reassign);
  const number = new Intl.NumberFormat(leadLocale(i18n));
  const [managementAccess, setManagementAccess] = useState({});
  const canViewMemberDrawer = user?.role === "Admin" && managementAccess.role === "Admin";
  const [memberId, setMemberId] = useState(null);
  const [memberDetails, setMemberDetails] = useState(null);
  const [teamUsers, setTeamUsers] = useState([]);

  useEffect(() => {
    if (!memberId || !canViewMemberDrawer) return;
    let active = true;
    getAllUsers().then(({ data }) => {
      if (active) setTeamUsers(data || []);
    }).catch(() => { if (active) setTeamUsers([]); });
    return () => { active = false; };
  }, [memberId, canViewMemberDrawer]);

  const ownsLead = (lead) => managementAccess.role === "Admin" || (Boolean(user?.id) && String(lead?.assignedSalesPerson?._id ?? lead?.assignedSalesPerson ?? "") === String(user.id));
  const canEditLead = (lead) => Boolean(lead && managementAccess.update && ownsLead(lead));
  const canDeleteLead = (lead) => Boolean(lead && managementAccess.delete && ownsLead(lead));

  const [canCreateLead, setCanCreateLead] = useState(false);
  const [visibility, setVisibility] = useState(null);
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
  const [creationError, setCreationError] = useState(null);
  const [creationSuccess, setCreationSuccess] = useState(false);
  const [error, setError] = useState("");

  // Assignee dropdown states
  const [assignees, setAssignees] = useState([]);
  const [assigneeLoading, setAssigneeLoading] = useState(false);
  const [assigneeError, setAssigneeError] = useState("");

  // Search and Filter States
  const [searchTerm, setSearchTerm] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [projectFilter, setProjectFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [budgetFilter, setBudgetFilter] = useState("All");

  const budgetRanges = [
    { value: "under5" },
    { value: "5to10" },
    { value: "10to25" },
    { value: "25to50" },
    { value: "50to100" },
    { value: "above100" },
  ];

  useEffect(() => {
    if (notificationRecord?.type !== "lead") return undefined;
    let active = true;
    getSingleLead(notificationRecord.id).then(({ data }) => { if (active) setViewLead(data); }).catch((err) => { if (active) setError({ message: err.message, fallback: "leads.errors.fetch" }); });
    return () => { active = false; };
  }, [notificationRecord]);

  useEffect(() => {
    let active = true;
    const refreshPermission = () => getLeadCreatePermission().then(({ data }) => {
      if (active) {
        setCanCreateLead(data?.create === true);
      }
    }).catch(() => { if (active) setCanCreateLead(false); });
    setCanCreateLead(false);
    refreshPermission();
    window.addEventListener("focus", refreshPermission);
    return () => { active = false; window.removeEventListener("focus", refreshPermission); };
  }, [user?.id, user?._id]);

  useEffect(() => {
    let latest = 0;
    const refresh = async () => {
      const request = ++latest;
      try {
        const { data } = await getAssignmentPermissions();
        if (request === latest) setAssignmentAccess({ assign: data?.assign === true, reassign: data?.reassign === true, bulkAssign: data?.bulkAssign === true });
      } catch {
        if (request === latest) setAssignmentAccess({ assign: false, reassign: false, bulkAssign: false });
      }
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => { latest++; window.removeEventListener("focus", refresh); };
  }, [user?.id, user?._id, user?.role, showForm, viewLead?._id]);

  useEffect(() => {
    let active = true;
    const refresh = () => getLeadManagementPermissions().then(({ data }) => {
      if (active) setManagementAccess(data || {});
    }).catch(() => { if (active) setManagementAccess({}); });
    refresh(); window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [user?.id]);

  // Fetch Leads
  const fetchLeads = async () => {
    try {
      setError("");
      setLoading(true);

      const response = await getAllLeads();
      const visibleLeads = response.data || [];
      setLeads(visibleLeads);
      setViewLead((current) => current && visibleLeads.some((lead) => String(lead._id) === String(current._id)) ? current : null);
    } catch (error) {
      setLeads([]); setViewLead(null);
      setError({ message: error.message, fallback: "leads.errors.fetch" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const { data } = await getLeadVisibility();
        if (!active) return;
        const allowed = hasLeadVisibility(data);
        setVisibility(allowed);
        if (allowed) await fetchLeads();
        else { setLeads([]); setViewLead(null); setLoading(false); }
      } catch {
        if (active) { setVisibility(false); setLeads([]); setViewLead(null); setLoading(false); setError({ message: "Unable to verify lead visibility.", fallback: "leads.errors.fetch" }); }
      }
    };
    refresh(); window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [user?.id]);

  const selectedUserAssignmentAllowed = () => selectedLead ? mayChangeAssignment(assignmentAccess, selectedLead.assignedSalesPerson) : assignmentAccess.assign;

  // Fetch eligible active users for Assigned To dropdown
  useEffect(() => {
    if (!showForm || !(selectedUserAssignmentAllowed())) return;

    let isMounted = true;

    const loadAssignees = async () => {
      try {
        setAssigneeLoading(true);
        setAssigneeError("");

        const response = await getLeadAssignees();

        if (isMounted) {
          setAssignees(response.data || []);
        }
      } catch (error) {
        if (isMounted) {
          setAssigneeError({ message: error.message, fallback: "leads.errors.assignees" });
        }
      } finally {
        if (isMounted) {
          setAssigneeLoading(false);
        }
      }
    };

    loadAssignees();

    return () => {
      isMounted = false;
    };
  }, [showForm, selectedLead, assignmentAccess]);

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
      lead.leadStatus === statusFilter ||
      (isTeamMember && statusFilter === "New" && isTeamMemberNewStatus(lead.leadStatus));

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
    .filter((lead) => selectedIds.has(lead._id) && mayChangeAssignment(assignmentAccess, lead.assignedSalesPerson))
    .map((lead) => lead._id);

  const changeSelection = (ids, checked) => {
    if (!canBulkAssign) return;

    setAssignmentMessage("");

    setSelectedIds((current) => {
      const next = new Set(current);

      for (const id of ids) {
        if (checked && filteredLeads.some((lead) => lead._id === id && mayChangeAssignment(assignmentAccess, lead.assignedSalesPerson))) next.add(id);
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
        current.filter((lead) => user?.role === "Admin" || !assignedIds.has(lead._id) || String(data.assignedSalesPerson._id) === String(user?.id)).map((lead) =>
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

      setAssignmentMessage({
        count: data.assignedCount,
        name: data.assignedSalesPerson.name,
      });
    } catch (error) {
      setError({ message: error.message, fallback: "leads.errors.assign" });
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
    (lead) => isTeamMember ? isTeamMemberNewStatus(lead.leadStatus) : lead.leadStatus === "New"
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

  // Add Lead
  const handleAddLead = () => {
    if (!canCreateLead) return;

    setSelectedLead(null);
    setShowForm(true);
    setError("");
    setCreationError(null);
    setCreationSuccess(false);
    setAssigneeError("");
  };

  // Create or Update Lead Form
  const handleSubmitLead = async (formData) => {
    if (selectedLead ? !canEditLead(selectedLead) : !canCreateLead) return;

    const otherLeads = selectedLead ? leads.filter((lead) => String(lead._id) !== String(selectedLead._id)) : leads;
    const duplicateMessage = duplicateLeadMessage(otherLeads, formData);
    if (duplicateMessage) {
      const showError = selectedLead ? setError : setCreationError;
      showError({ message: duplicateMessage, fallback: "leads.errors.save" });
      return;
    }

    try {
      setSaving(true);
      setError("");
      setCreationError(null);

      if (selectedLead) {
        await updateLead(selectedLead._id, formData);
      } else {
        await createLead(formData);
      }

      await fetchLeads();

      setShowForm(false);
      setSelectedLead(null);
      if (!selectedLead) setCreationSuccess(true);
    } catch (error) {
      if (selectedLead) setError({ message: error.message, fallback: "leads.errors.save" });
      else setCreationError({ message: error.message, fallback: "leads.errors.save" });
    } finally {
      setSaving(false);
    }
  };

  // Edit Lead
  // Executive uses the restricted LeadView instead of full LeadForm.
  const handleEditLead = (lead) => {
    setError("");

    if (!canEditLead(lead)) return;

    setViewLead(null);
    setSelectedLead(lead);
    setShowForm(true);
  };

  // Delete Lead - Admin Only
  const handleDeleteLead = async () => {
    if (!canDeleteLead(deleteLead)) return;

    try {
      setError("");

      await deleteLeadAPI(deleteLead._id);

      setDeleteLead(null);

      if (viewLead?._id === deleteLead._id) {
        setViewLead(null);
      }

      await fetchLeads();
    } catch (error) {
      setError({ message: error.message, fallback: "leads.errors.delete" });
    }
  };

  // View Lead
  const handleViewLead = (lead) => {
    setViewLead(lead);
  };

  // Update Lead from LeadView
  const handleUpdateViewedLead = async (id, changes, saveLead = updateLeadFromDrawer) => {
    try {
      const { data } = await saveLead(id, changes);

      if (user?.role !== "Admin" && changes.assignedSalesPerson && String(changes.assignedSalesPerson) !== String(user.id)) {
        setLeads((current) => current.filter((lead) => lead._id !== id));
        setViewLead((current) => current?._id === id ? null : current);
        return data;
      }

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
      setError({ message: error.message, fallback: "leads.errors.update" });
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

  if (canViewMemberDrawer && visibility === true && memberDetails) {
    return <SalesTeamView user={memberDetails} onClose={() => setMemberDetails(null)} />;
  }

  return (
    <div className="space-y-4">
      {canViewMemberDrawer && visibility === true && memberId && (
        <AdminMemberDrawer
          key={memberId}
          userId={memberId}
          users={teamUsers}
          onClose={() => setMemberId(null)}
          onView={(member) => { setMemberId(null); setMemberDetails(member); }}
        />
      )}
      {!showForm && (
        <LeadsHeader
          onAddLead={handleAddLead}
          canCreateLead={canCreateLead}
        />
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {leadErrorLabel(t, error)}
        </div>
      )}
      {creationSuccess && !showForm && <div role="status" className="flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"><span>{t("leadForm.creationSuccess", { defaultValue: "Lead created successfully." })}</span><button type="button" aria-label={t("common.close", { defaultValue: "Close" })} onClick={() => setCreationSuccess(false)}>×</button></div>}

      {!showForm && visibility === false && <p role="status" className="rounded-lg border border-[#E4E0D8] bg-white p-4 text-sm text-[#555149]">{t("leads.visibilityDenied", { defaultValue: "Your role does not have permission to view leads." })}</p>}
      {!showForm && visibility === null && <p role="status" className="text-sm text-[#858078]">{t("leads.loading")}</p>}
      {!showForm && visibility === true && (
        <>
          {/* Summary Cards */}
          {isSalesExecutive ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: "navigation.myLeads", value: totalLeads },
                { label: "dashboard.newLeads", value: newLeads },
                { label: "leads.won", value: wonLeads },
                { label: "leads.lost", value: lostLeads },
              ].map((item) => (
                <div
                  key={item.label}
                  className="bg-white border border-[#E4E0D8] rounded-lg px-4 py-3"
                >
                  <p className="text-xs text-[#858078]">
                    {t(item.label)}
                  </p>
                  <h3 className="text-xl font-semibold text-[#252525] mt-1">
                    {number.format(item.value)}
                  </h3>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white border border-[#E4E0D8] rounded-lg px-4 py-3">
                <p className="text-xs text-[#858078]">{t("leads.total")}</p>
                <h3 className="text-xl font-semibold text-[#252525] mt-1">
                  {number.format(totalLeads)}
                </h3>
              </div>

              <div className="bg-white border border-[#E4E0D8] rounded-lg px-4 py-3">
                <p className="text-xs text-[#858078]">{t("leads.active")}</p>
                <h3 className="text-xl font-semibold text-[#252525] mt-1">
                  {number.format(activeLeads)}
                </h3>
              </div>

              <div className="bg-white border border-[#E4E0D8] rounded-lg px-4 py-3">
                <p className="text-xs text-[#858078]">{t("leads.highPriority")}</p>
                <h3 className="text-xl font-semibold text-[#252525] mt-1">
                  {number.format(highPriorityLeads)}
                </h3>
              </div>

              <div className="bg-white border border-[#E4E0D8] rounded-lg px-4 py-3">
                <p className="text-xs text-[#858078]">{t("leads.unassigned")}</p>
                <h3 className="text-xl font-semibold text-[#252525] mt-1">
                  {number.format(unassignedLeads)}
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
                {t("leads.all")}
              </button>

              <button
                type="button"
                onClick={() => {
                  setPriorityFilter("High");
                  setStatusFilter("All");
                }}
                className={filterButtonClass(priorityFilter === "High")}
              >
                {t("leads.highPriority")}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter("New");
                  setPriorityFilter("All");
                }}
                className={filterButtonClass(statusFilter === "New")}
              >
                {t("dashboard.newLeads")}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter("Follow-up");
                  setPriorityFilter("All");
                }}
                className={filterButtonClass(statusFilter === "Follow-up")}
              >
                {t("leads.statuses.followup")}
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter("Converted");
                  setPriorityFilter("All");
                }}
                className={filterButtonClass(statusFilter === "Converted")}
              >
                {t("leads.statuses.converted")}
              </button>

              <div className="ml-auto flex items-center gap-2 flex-wrap">
                <span className="text-xs text-[#858078] whitespace-nowrap">
                  {t("leads.visibleCount", {
                    shown: number.format(filteredLeads.length),
                    total: number.format(totalLeads),
                  })}
                </span>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="text-xs font-medium text-[#A1844B] hover:text-[#80683D]"
                  >
                    {t("common.clear")}
                  </button>
                )}

                {canBulkAssign && (
                  <>
                    <span
                      className="text-xs text-[#555149]"
                      aria-live="polite"
                    >
                      {t("leads.selectedCount", {
                        formattedCount: number.format(visibleSelectedIds.length),
                      })}
                    </span>

                    <button
                      type="button"
                      disabled={loading || !visibleSelectedIds.length}
                      onClick={() =>
                        setBulkAssignmentIds(visibleSelectedIds)
                      }
                      className="rounded-md bg-[#24231F] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                    >
                      {t("leads.assign")}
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
                placeholder={t("leads.filters.search")}
                className="h-8 w-full sm:w-56 rounded-md border border-[#E4E0D8] bg-white px-3 text-xs text-[#252525] outline-none placeholder:text-[#A6A198] focus:border-[#B99550]"
              />

              <select
                value={propertyFilter}
                onChange={(e) => setPropertyFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">{t("leads.filters.properties")}</option>
                {[...new Set([...propertyTypes, ...getUniqueOptions("propertyType")])].map((type) => (
                  <option key={type} value={type}>
                    {leadValueLabel(t, "propertyType", type)}
                  </option>
                ))}
              </select>

              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">{t("leads.filters.projects")}</option>
                {getUniqueOptions("projectType").map((type) => (
                  <option key={type} value={type}>
                    {leadValueLabel(t, "projectType", type)}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">{t("leads.filters.statuses")}</option>
                {leadStatuses.map((status) => (
                  <option key={status} value={status}>
                    {leadValueLabel(t, "leadStatus", status)}
                  </option>
                ))}
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">{t("leads.filters.priorities")}</option>
                {getUniqueOptions("leadPriority").map((priority) => (
                  <option key={priority} value={priority}>
                    {leadValueLabel(t, "leadPriority", priority)}
                  </option>
                ))}
              </select>

              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">{t("leads.filters.sources")}</option>
                {getUniqueOptions("leadSource").map((source) => (
                  <option key={source} value={source}>
                    {t(`leadForm.sources.${source}`, { defaultValue: source })}
                  </option>
                ))}
              </select>

              <select
                value={budgetFilter}
                onChange={(e) => setBudgetFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">{t("leads.filters.budgets")}</option>
                {budgetRanges.map((range) => (
                  <option key={range.value} value={range.value}>
                    {t("leads.budgets." + range.value)}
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
              {t("leads.assigned", {
                ...assignmentMessage,
                formattedCount: number.format(assignmentMessage.count),
              })}
            </p>
          )}

          {loading ? (
            <div className="rounded-lg border border-[#E4E0D8] bg-white p-8 text-center text-sm text-[#858078]">
              {t("leads.loading")}
            </div>
          ) : (
            <LeadsTable
              leads={filteredLeads}
              onView={handleViewLead}
              onViewAssignee={canViewMemberDrawer ? setMemberId : undefined}
              onEdit={handleEditLead}
              onDelete={setDeleteLead}
              canEditLead={canEditLead}
              canDeleteLead={canDeleteLead}
              isSalesExecutive={isSalesExecutive}
              isTeamMember={isTeamMember}
              selection={
                canBulkAssign
                  ? {
                      ids: selectedIds,
                      count: visibleSelectedIds.length,
                      onChange: changeSelection,
                      canSelect: (lead) => mayChangeAssignment(assignmentAccess, lead.assignedSalesPerson),
                    }
                  : undefined
              }
            />
          )}
        </>
      )}

      {/* Full Lead Form - Admin Only */}
      {showForm && (selectedLead ? canEditLead(selectedLead) : canCreateLead) && (
        <LeadForm
          key={selectedLead?._id || "new-lead"}
          initialData={selectedLead}
          user={user}
          canAssignLead={selectedUserAssignmentAllowed()}
          followUpAccess={followUpAccess}
          managementAccess={managementAccess}
          onSubmit={handleSubmitLead}
          onCancel={() => {
            setShowForm(false);
            setSelectedLead(null);
          }}
          saving={saving}
          assignees={assignees}
          assigneeLoading={assigneeLoading}
          assigneeError={assigneeError}
          existingLeads={leads}
          creationError={creationError}
        />
      )}

      {/* View / Role-based Edit */}
      {viewLead && visibility === true && (
        <LeadView
          key={viewLead._id}
          lead={viewLead}
          user={user}
          assignmentAccess={assignmentAccess}
          managementAccess={managementAccess}
          onClose={() => setViewLead(null)}
          onUpdate={handleUpdateViewedLead}
          onUpdateRequirements={(id, changes) =>
            handleUpdateViewedLead(id, changes, updateLead)
          }
          statuses={leadStatuses}
        />
      )}

      {/* Delete - hidden for Sales Executive */}
      {deleteLead && canDeleteLead(deleteLead) && (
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
