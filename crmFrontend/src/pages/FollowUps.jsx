
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { followUpMessage, followUpStatus, followUpType } from "../components/followups/followUpUi";
import { localizeMaterialValidity } from "../components/materials/materialUi";

import PageHeader from "../layouts/PageHeader";
import FollowUpForm from "../components/followups/FollowUpForm";

import { getAllLeads } from "../services/leadService";

import {
  getAllFollowUps,
  getSingleFollowUp,
  createFollowUp,
  updateFollowUp,
} from "../services/followUpService";

import {
  ClipboardList,
  Clock,
  CheckCircle,
  AlertCircle,
  Pencil,
  CalendarClock,
} from "lucide-react";

function FollowUps({ user, notificationRecord, access }) {
  const { t } = useTranslation();
  const rescheduleForm = useRef(null);
  useEffect(() => {
    for (const field of Array.from(rescheduleForm.current?.elements || [])) if (field.validity?.customError) localizeMaterialValidity(field, t);
  }, [t]);
  const canView = access?.view === true;
  const canCreate = access?.create === true;
  const canUpdate = access?.update === true;

  const [followUps, setFollowUps] = useState([]);
  const [leads, setLeads] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");

  const [showForm, setShowForm] = useState(false);
  const [editingFollowUp, setEditingFollowUp] = useState(null);

  // Reschedule states
  const [reschedulingFollowUp, setReschedulingFollowUp] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");

  // Fetch follow-ups and assigned leads
  const fetchData = async () => {
    try {
      setLoading(true);
      setError("");

      const followUpResponse = canView ? await getAllFollowUps() : { success: true, data: [] };

      if (followUpResponse?.success) {
        setFollowUps(followUpResponse.data || []);
      } else {
        setFollowUps([]);
        setError(
          followUpResponse?.message || "Unable to fetch follow-ups."
        );
      }

      if (canCreate) {
        const leadResponse = await getAllLeads();

        if (leadResponse?.success) {
          setLeads(leadResponse.data || []);
        } else {
          setLeads([]);
        }
      } else {
        setLeads([]);
      }
    } catch (err) {
      console.error("Follow-Up Fetch Error:", err);
      setError(err.message || "Something went wrong while fetching data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [user?.role, canView, canCreate]);

  useEffect(() => {
    if (notificationRecord?.type !== "followUp" || !canView || !canUpdate) return undefined;
    let active = true;
    getSingleFollowUp(notificationRecord.id).then(({ data }) => { if (active) { setEditingFollowUp(data); setShowForm(true); } }).catch((err) => { if (active) setError(err.message || "Unable to load follow-up."); });
    return () => { active = false; };
  }, [notificationRecord, canView, canUpdate]);

  // Format date for date input without timezone shifting
  const formatDateForInput = (date) => {
    if (!date) return "";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return "";

    const year = parsedDate.getFullYear();
    const month = String(parsedDate.getMonth() + 1).padStart(2, "0");
    const day = String(parsedDate.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  // Open Add Follow-Up form
  const handleAddFollowUp = () => {
    if (!canCreate) return;
    setEditingFollowUp(null);
    setReschedulingFollowUp(null);
    setRescheduleDate("");
    setRescheduleTime("");
    setError("");
    setShowForm(true);
  };

  // Open Edit Follow-Up form
  const handleEditFollowUp = (followUp) => {
    if (!canUpdate) return;
    setReschedulingFollowUp(null);
    setRescheduleDate("");
    setRescheduleTime("");
    setEditingFollowUp(followUp);
    setError("");
    setShowForm(true);
  };

  // Open Reschedule form
  const handleRescheduleFollowUp = (followUp) => {
    if (!canUpdate || (followUp.followUpType === "Site Visit" && !access?.scheduleSiteVisit)) return;
    setShowForm(false);
    setEditingFollowUp(null);
    setReschedulingFollowUp(followUp);
    setRescheduleDate(formatDateForInput(followUp.followUpDate));
    setRescheduleTime(followUp.followUpTime || "");
    setError("");
  };

  // Close Reschedule form
  const handleCancelReschedule = () => {
    setReschedulingFollowUp(null);
    setRescheduleDate("");
    setRescheduleTime("");
    setError("");
  };

  // Submit Reschedule
  const handleSubmitReschedule = async (e) => {
    e.preventDefault();

    if (!canUpdate || !reschedulingFollowUp?._id || (reschedulingFollowUp.followUpType === "Site Visit" && !access?.scheduleSiteVisit)) return;

    if (!rescheduleDate || !rescheduleTime) {
      setError("Please select a new date and time.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const response = await updateFollowUp(reschedulingFollowUp._id, {
        followUpDate: rescheduleDate,
        followUpTime: rescheduleTime,
        status: "Rescheduled",
      });

      if (response?.success) {
        setReschedulingFollowUp(null);
        setRescheduleDate("");
        setRescheduleTime("");
        await fetchData();
      } else {
        setError(response?.message || "Unable to reschedule follow-up.");
      }
    } catch (err) {
      console.error("Reschedule Follow-Up Error:", err);
      setError(err.message || "Something went wrong while rescheduling.");
    } finally {
      setSaving(false);
    }
  };

  // Close Add / Edit form
  const handleCancelForm = () => {
    setShowForm(false);
    setEditingFollowUp(null);
    setError("");
  };

  // Create Follow-Up
  const handleCreateFollowUp = async (formData) => {
    if (!canCreate) return;
    try {
      setSaving(true);
      setError("");

      const response = await createFollowUp(formData);

      if (response?.success) {
        setShowForm(false);
        setEditingFollowUp(null);
        await fetchData();
      } else {
        setError(response?.message || "Unable to create follow-up.");
      }
    } catch (err) {
      console.error("Create Follow-Up Error:", err);
      setError(err.message || "Something went wrong while creating follow-up.");
    } finally {
      setSaving(false);
    }
  };

  // Update Follow-Up
  const handleUpdateFollowUp = async (formData) => {
    if (!canUpdate || !editingFollowUp?._id) return;

    try {
      setSaving(true);
      setError("");

      const response = await updateFollowUp(
        editingFollowUp._id,
        formData
      );

      if (response?.success) {
        setShowForm(false);
        setEditingFollowUp(null);
        await fetchData();
      } else {
        setError(response?.message || "Unable to update follow-up.");
      }
    } catch (err) {
      console.error("Update Follow-Up Error:", err);
      setError(err.message || "Something went wrong while updating follow-up.");
    } finally {
      setSaving(false);
    }
  };

  // Summary cards
  const summaryCards = [
    {
      label: "Total Follow-Ups",
      value: followUps.length,
      icon: ClipboardList,
    },
    {
      label: "Pending",
      value: followUps.filter((item) => item.status === "Pending").length,
      icon: Clock,
    },
    {
      label: "Completed",
      value: followUps.filter((item) => item.status === "Completed").length,
      icon: CheckCircle,
    },
    {
      label: "Missed",
      value: followUps.filter((item) => item.status === "Missed").length,
      icon: AlertCircle,
    },
  ];

  const statuses = [
    "All",
    "Pending",
    "Completed",
    "Rescheduled",
    "Missed",
  ];

  const filterButtonClass = (active) =>
    `px-3 py-1.5 rounded-full text-xs font-medium border transition-colors whitespace-nowrap ${
      active
        ? "bg-[#E9E1D1] border-[#D8C9A9] text-[#80683D]"
        : "bg-white border-[#E4E0D8] text-[#858078] hover:bg-[#FAF9F6]"
    }`;

  const selectClass =
    "h-8 rounded-md border border-[#E4E0D8] bg-white px-2 text-xs text-[#555149] outline-none focus:border-[#B99550]";

  // Search and filters
  const filteredFollowUps = followUps.filter((item) => {
    const search = searchTerm.trim().toLowerCase();

    const leadNumber = item.leadId?.leadNumber?.toLowerCase() || "";
    const customerName = item.leadId?.customerName?.toLowerCase() || "";
    const mobileNumber = item.leadId?.mobileNumber || "";

    const matchesSearch =
      !search ||
      leadNumber.includes(search) ||
      customerName.includes(search) ||
      mobileNumber.includes(search);

    const matchesStatus =
      statusFilter === "All" || item.status === statusFilter;

    const matchesType =
      typeFilter === "All" || item.followUpType === typeFilter;

    return matchesSearch && matchesStatus && matchesType;
  });

  const handleClearFilters = () => {
    setSearchTerm("");
    setStatusFilter("All");
    setTypeFilter("All");
  };

  // Format date for display
  const formatDate = (date) => {
    if (!date) return "—";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="space-y-4">

      {/* Page Header */}
      {!showForm && !reschedulingFollowUp && (
        <PageHeader
          title={t("followUpUi.title")}
          description={t("followUpUi.description")}
          buttonText={canCreate ? t("followUpUi.add") : undefined}
          onButtonClick={handleAddFollowUp}
        />
      )}

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
          {followUpMessage(t, error)}
        </div>
      )}

      {/* Reschedule Form */}
      {reschedulingFollowUp && canUpdate ? (
        <div className="bg-white border border-[#E4E0D8] rounded-xl overflow-hidden">

          <div className="px-6 py-5 border-b border-[#E4E0D8]">
            <div className="flex items-center gap-2">
              <CalendarClock size={19} className="text-[#A1844B]" />

              <h2 className="text-lg font-semibold text-[#252525]">
                {t("followUpUi.rescheduleTitle")}
              </h2>
            </div>

            <p className="text-sm text-[#858078] mt-1">
              {reschedulingFollowUp.leadId?.leadNumber || "—"} -{" "}
              {reschedulingFollowUp.leadId?.customerName || "—"}
            </p>
          </div>

          <form ref={rescheduleForm} onSubmit={handleSubmitReschedule} onInvalid={(event) => localizeMaterialValidity(event.target, t)} onInput={(event) => event.target.setCustomValidity?.("")}>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-5">

              <div>
                <label className="block text-sm font-medium text-[#555149] mb-2">
                  {t("followUpUi.newDate")}
                </label>

                <input
                  type="date"
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 text-sm text-[#252525] bg-white border border-[#E4E0D8] rounded-lg outline-none focus:border-[#B99550]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#555149] mb-2">
                  {t("followUpUi.newTime")}
                </label>

                <input
                  type="time"
                  value={rescheduleTime}
                  onChange={(e) => setRescheduleTime(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 text-sm text-[#252525] bg-white border border-[#E4E0D8] rounded-lg outline-none focus:border-[#B99550]"
                />
              </div>

              <div className="sm:col-span-2">
                <p className="text-xs text-[#858078]">
                  {t("followUpUi.currentStatus")}: {followUpStatus(t, reschedulingFollowUp.status)}
                </p>

                <p className="text-xs text-[#858078] mt-1">
                  {t("followUpUi.rescheduleHint")}
                </p>
              </div>

            </div>

            <div className="flex justify-end gap-3 px-6 py-4 bg-[#FAF9F6] border-t border-[#E4E0D8]">

              <button
                type="button"
                onClick={handleCancelReschedule}
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-[#555149] border border-[#E4E0D8] rounded-lg hover:bg-white disabled:opacity-60"
              >
                {t("common.cancel")}
              </button>

              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-[#252525] rounded-lg hover:bg-[#3A3A3A] disabled:opacity-60"
              >
                {t(saving ? "followUpUi.rescheduling" : "followUpUi.confirmReschedule")}
              </button>

            </div>
          </form>
        </div>

      ) : showForm && (editingFollowUp ? canUpdate : canCreate) ? (

        /* Add / Edit Follow-Up Form */
        <FollowUpForm
          canScheduleSiteVisit={access?.scheduleSiteVisit === true}
          key={editingFollowUp?._id || "new-follow-up"}
          leads={leads}
          followUp={editingFollowUp}
          onSubmit={
            editingFollowUp
              ? handleUpdateFollowUp
              : handleCreateFollowUp
          }
          onCancel={handleCancelForm}
          saving={saving}
        />

      ) : (

        canView ? <>
          {/* Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {summaryCards.map((item) => {
              const Icon = item.icon;

              return (
                <div
                  key={item.label}
                  className="bg-white border border-[#E4E0D8] rounded-lg px-4 py-3"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-[#858078]">
                      {item.label === "Total Follow-Ups" ? t("followUpUi.total") : followUpStatus(t, item.label)}
                    </p>

                    <Icon size={16} className="text-[#A1844B]" />
                  </div>

                  <h3 className="text-xl font-semibold text-[#252525] mt-1">
                    {item.value}
                  </h3>
                </div>
              );
            })}
          </div>

          {/* Filters and Search */}
          <div className="bg-white border border-[#E4E0D8] rounded-lg p-3 space-y-3">

            <div className="flex flex-wrap items-center gap-2">
              {statuses.map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={filterButtonClass(statusFilter === status)}
                >
                  {status === "All" ? t("followUpUi.all") : followUpStatus(t, status)}
                </button>
              ))}

              <div className="ml-auto flex items-center gap-2">
                <span className="text-xs text-[#858078]">
                  {t("leads.visibleCount", { shown: filteredFollowUps.length, total: followUps.length })}
                </span>

                {(searchTerm ||
                  statusFilter !== "All" ||
                  typeFilter !== "All") && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="text-xs font-medium text-[#A1844B]"
                  >
                    {t("common.clear")}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t("leads.filters.search")}
                className="h-8 w-full sm:w-60 rounded-md border border-[#E4E0D8] bg-white px-3 text-xs outline-none focus:border-[#B99550]"
              />

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className={selectClass}
              >
                <option value="All">{t("followUpUi.allTypes")}</option>
                {["Call", "WhatsApp", "Email", "Meeting", "Site Visit"].map((type) => <option key={type} value={type}>{followUpType(t, type)}</option>)}
              </select>
            </div>
          </div>

          {/* Follow-Ups Table */}
          <div className="bg-white border border-[#E4E0D8] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left whitespace-nowrap">

                <thead className="bg-[#F8F7F3] border-b border-[#E4E0D8]">
                  <tr className="text-xs text-[#77736D]">
                    <th className="px-4 py-3 font-medium">
                      {t("followUpUi.leadCustomer")}
                    </th>

                    <th className="px-4 py-3 font-medium">
                      {t("followUpUi.dateTime")}
                    </th>

                    <th className="px-4 py-3 font-medium">
                      {t("followUpUi.type")}
                    </th>

                    <th className="px-4 py-3 font-medium">
                      {t("followUpUi.notes")}
                    </th>

                    <th className="px-4 py-3 font-medium">
                      {t("followUpUi.next")}
                    </th>

                    <th className="px-4 py-3 font-medium">
                      {t("followUpUi.status")}
                    </th>

                    {canUpdate && (
                      <th className="px-4 py-3 font-medium">
                        {t("common.actions")}
                      </th>
                    )}
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan={canUpdate ? 7 : 6}
                        className="px-4 py-12 text-center text-sm text-[#858078]"
                      >
                        {t("followUpUi.loading")}
                      </td>
                    </tr>
                  ) : filteredFollowUps.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canUpdate ? 7 : 6}
                        className="px-4 py-12 text-center text-sm text-[#858078]"
                      >
                        {t("followUpUi.empty")}
                      </td>
                    </tr>
                  ) : (
                    filteredFollowUps.map((item) => (
                      <tr
                        key={item._id}
                        className="border-b border-[#F0EEE9] text-xs text-[#555149]"
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium">
                            {item.leadId?.leadNumber || "—"}
                          </div>

                          <div className="text-[#858078] mt-1">
                            {item.leadId?.customerName || "—"}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          {formatDate(item.followUpDate)}{" "}
                          {item.followUpTime}
                        </td>

                        <td className="px-4 py-3">
                          {followUpType(t, item.followUpType)}
                        </td>

                        <td className="px-4 py-3 max-w-xs truncate">
                          {item.discussionNotes}
                        </td>

                        <td className="px-4 py-3">
                          {formatDate(item.nextFollowUpDate)}
                        </td>

                        <td className="px-4 py-3">
                          {followUpStatus(t, item.status)}
                        </td>

                        {canUpdate && (
                          <td className="px-4 py-3">
                            {(user.role === "Admin" || String(item.createdBy?._id || item.createdBy) === String(user.id || user._id)) && <div className="flex items-center gap-2">

                              <button
                                type="button"
                                onClick={() => handleEditFollowUp(item)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#E4E0D8] text-[#80683D] hover:bg-[#F8F7F3] transition-colors"
                              >
                                <Pencil size={13} />
                                {t("common.edit")}
                              </button>

                              {(item.followUpType !== "Site Visit" || access?.scheduleSiteVisit) && <button
                                type="button"
                                onClick={() => handleRescheduleFollowUp(item)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#E4E0D8] text-[#555149] hover:bg-[#F8F7F3] transition-colors"
                              >
                                <CalendarClock size={13} />
                                {t("followUpUi.reschedule")}
                              </button>}

                            </div>}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>

              </table>
            </div>
          </div>
        </> : null
      )}
    </div>
  );
}

export default FollowUps;
