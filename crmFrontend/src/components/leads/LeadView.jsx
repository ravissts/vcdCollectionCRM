import { useTranslation } from "react-i18next";
import { assigneeId, leadDate, leadErrorLabel, leadFieldLabel, leadLocale, leadRequirementDescription, leadValueLabel } from "./leadDisplay";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { getDrawerAssignees, getLeadActivities, getLeadWorkspaceHistory } from "../../services/leadService";
import LeadFollowUps from "./LeadFollowUps";
import { activityTitle, activityDescription } from "./activityTranslations";
import { drawerAssignmentAccess } from "./assignmentPermissions";
import { getFollowUpPermissions } from "../../services/followUpService";
import LeadRequirementsForm, { LeadRequirementsReadOnly } from "./LeadRequirementsForm";
import leadStatuses from "./leadStatus";
import { standardStatuses, displayStatus, editableDisplayStatus, isSalesStatusLocked } from "./leadStatusRules";


const formatDateInput = (value) => {
  if (!value) return "";
  return String(value).slice(0, 10);
};

const input =
  "mt-1.5 w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] outline-none focus:border-[#B99550] disabled:opacity-60";

const primary =
  "rounded-lg bg-[#24231F] px-4 py-2 text-sm font-medium text-white hover:bg-[#302F2D] disabled:opacity-50";

function LeadOverview({
  lead,
  saving,
  canEdit,
  canAddNotes,
  canAssign,
  canEditStatus,
  isAdmin,
  canFollowUp,
  statusLocked,
  overviewDraft,
  setOverviewDraft,
  assignees,
  assigneeError,
  onRetryAssignees,
}) {
  const { t, i18n } = useTranslation();
  const statusOptions = isAdmin ? leadStatuses : standardStatuses;
  const locale = leadLocale(i18n);
  const currency = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });
  const updateDraft = (field, value) => {
    setOverviewDraft((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const sections = [
    [
      "leads.sections.customer",
      [
        ["leads.fields.mobileNumber", lead.mobileNumber],
        ["leads.fields.emailAddress", lead.emailAddress],
        ["leads.fields.alternateContactNumber", lead.alternateContactNumber],
        ["leads.fields.city", lead.city],
      ],
    ],
    [
      "leads.sections.project",
      [
        ["leads.fields.propertyType", leadValueLabel(t, "propertyType", lead.propertyType)],
        ["leads.fields.projectType", leadValueLabel(t, "projectType", lead.projectType)],
        [
          "leads.fields.estimatedProjectBudget",
          lead.estimatedProjectBudget != null
            ? currency.format(lead.estimatedProjectBudget)
            : "",
        ],
        ["leads.fields.expectedStartDate", leadDate(lead.expectedStartDate, locale)],
        ["leads.fields.requirementDescription", leadRequirementDescription(lead, i18n)],
      ],
    ],
    [
      "leads.sections.lead",
      [
        ["leads.fields.leadSource", lead.leadSource ? t(`leadForm.sources.${lead.leadSource}`, { defaultValue: lead.leadSource }) : lead.leadSource],
        ["leads.fields.leadPriority", leadValueLabel(t, "leadPriority", lead.leadPriority)],
        ["leads.fields.enquiryDate", leadDate(lead.enquiryDate, locale)],
        ["leads.fields.remarks", lead.remarks],
      ],
    ],
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 rounded-lg border border-[#E4E0D8] bg-[#FAF9F6] p-3 sm:grid-cols-2">
        {canEditStatus || canAssign ? (
          <>
            {canEditStatus ? <label className="block text-xs font-medium text-[#555149]">
              {t("leads.fields.leadStatus")}
              <select
                name="leadStatus"
                className={input}
                value={isAdmin ? overviewDraft.leadStatus || lead.leadStatus || "New" : overviewDraft.leadStatus}
                disabled={saving || statusLocked}
                onChange={(event) => updateDraft("leadStatus", event.target.value)}
              >
                {!isAdmin && !displayStatus(lead.leadStatus) && <option value="" disabled>{t("leadDrawer.selectStatus", { defaultValue: "Select a status" })}</option>}
                {(isAdmin ? lead.leadStatus : editableDisplayStatus(lead.leadStatus)) && !statusOptions.includes(lead.leadStatus) && lead.leadStatus !== "Follow-up" && (
                  <option value={lead.leadStatus} disabled>{leadValueLabel(t, "leadStatus", lead.leadStatus)}</option>
                )}
                {!isAdmin && (canFollowUp || lead.leadStatus === "Follow-up") && <option value="Follow-up" disabled={!canFollowUp}>{leadValueLabel(t, "leadStatus", "Follow-up")}</option>}
                {statusOptions.map((status) => (
                  <option key={status} value={status}>{leadValueLabel(t, "leadStatus", status)}</option>
                ))}
              </select>
            </label> : <div><p className="text-xs font-medium text-[#555149]">{t("leads.fields.leadStatus")}</p><p className="mt-1 text-sm">{leadValueLabel(t, "leadStatus", lead.leadStatus) || "?"}</p></div>}
            {canAssign ? <label className="block text-xs font-medium text-[#555149]">
              {t("leads.fields.assignedSalesPerson")}
              <select
                name="assignedSalesPerson"
                className={input}
                value={overviewDraft.assignedSalesPerson}
                disabled={saving || !assignees.length}
                onChange={(event) => updateDraft("assignedSalesPerson", event.target.value)}
              >
                {!assignees.some((person) => assigneeId(person) === overviewDraft.assignedSalesPerson) && (
                  <option value={overviewDraft.assignedSalesPerson} disabled>
                    {lead.assignedSalesPerson?.name || t(lead.assignedSalesPerson ? "leadDrawer.currentAssignee" : "leads.selectAssignee")}
                  </option>
                )}
                {assignees.map((person) => (
                  <option key={assigneeId(person)} value={assigneeId(person)}>{person.name} ({leadValueLabel(t, "role", person.role)})</option>
                ))}
              </select>
            </label> : <div><p className="text-xs font-medium text-[#555149]">{t("leads.fields.assignedSalesPerson")}</p><p className="mt-1 text-sm text-[#252525]">{lead.assignedSalesPerson?.name || "-"}</p></div>}
            {statusLocked && <p className="text-xs text-[#858078] sm:col-span-2">{displayStatus(lead.leadStatus) ? t("leadDrawer.finalStatusLocked") : t("leadDrawer.statusNeedsAdmin", { status: lead.leadStatus || t("leadDrawer.notSet") })}</p>}
            {!statusLocked && !displayStatus(lead.leadStatus) && <p className="text-xs text-[#858078] sm:col-span-2">{t("leadDrawer.statusNeedsCorrection", { status: lead.leadStatus || t("leadDrawer.notSet") })}</p>}
            {canAssign && assigneeError && (
              <div className="flex items-center gap-2 text-xs sm:col-span-2">
                <p role="alert" className="text-red-700">{leadErrorLabel(t, assigneeError)}</p>
                <button
                  type="button"
                  className="font-medium text-[#80683D] underline"
                  onClick={onRetryAssignees}
                >
                  {t("common.retry")}
                </button>
              </div>
            )}
          </>
        ) : [
          ["leads.fields.leadStatus", leadValueLabel(t, "leadStatus", lead.leadStatus)],
          ["leads.fields.assignedSalesPerson", lead.assignedSalesPerson?.name],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-xs font-medium text-[#555149]">{t(label)}</p>
            <p className="mt-1 text-sm text-[#252525]">{value || "?"}</p>
          </div>
        ))}
      </div>

      {sections.map(([heading, fields]) => (
        <section
          key={heading}
          className="border-b border-[#E4E0D8] pb-4 last:border-b-0"
        >
          <h3 className="mb-3 text-sm font-semibold text-[#252525]">
            {t(heading)}
          </h3>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {fields.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-[#858078]">
                  {t(label)}
                </dt>

                <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-[#252525]">
                  {value || "—"}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}

      {(canEdit || canAddNotes) && (
        <section className="space-y-4 rounded-lg border border-[#E4E0D8] p-4">
          <div>
            <h3 className="text-sm font-semibold text-[#252525]">
              {t("leadDrawer.updateHeading")}
            </h3>

            <p className="mt-1 text-xs text-[#858078]">
              {t("leadDrawer.updateDescription")}
            </p>
          </div>

          {canEdit && <label className="block text-xs font-medium text-[#555149]">
            {t("leads.fields.expectedStartDate")}

            <input
              name="expectedStartDate"
              type="date"
              className={input}
              value={overviewDraft.expectedStartDate}
              disabled={saving}
              onChange={(event) =>
                updateDraft("expectedStartDate", event.target.value)
              }
            />
          </label>}

          {canAddNotes && <label className="block text-xs font-medium text-[#555149]">
            {t("leads.fields.remarks")}

            <textarea
              name="remarks"
              rows={3}
              className={input}
              value={overviewDraft.remarks}
              disabled={saving}
              placeholder={t("leadDrawer.remarksPlaceholder")}
              onChange={(event) =>
                updateDraft("remarks", event.target.value)
              }
            />
          </label>}
        </section>
      )}
    </div>
  );
}

const activityDateFields = new Set([
  "expectedStartDate",
  "expectedCompletionDate",
  "enquiryDate",
  "createdAt",
  "updatedAt",
]);

function activityValue(t, locale, field, value) {
  if (value == null || (typeof value === "string" && !value.trim())) return "\u2014";
  const name = field.split(".").at(-1);
  if (activityDateFields.has(name)) {
    return leadDate(value, locale, { day: "numeric", month: "short", year: "numeric" });
  }
  if (typeof value === "boolean") return t(value ? "common.yes" : "common.no");
  if (typeof value === "number") {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 20 }).format(value);
  }
  return typeof value === "object" ? JSON.stringify(value) : leadValueLabel(t, name, String(value));
}

export function ActivityChangeValue({ activity, field, oldValue, newValue, t, locale }) {
  if (activity.action === "LEAD_ASSIGNED" && activity.description === "Lead assigned at creation" && field === "assignedSalesPerson" && (oldValue == null || oldValue === "Unassigned")) {
    return activityValue(t, locale, field, newValue);
  }
  return <>{activityValue(t, locale, field, oldValue)}{" → "}{activityValue(t, locale, field, newValue)}</>;
}

function activityTimestamp(value, locale) {
  const timestamp = new Date(value);
  if (value == null || Number.isNaN(timestamp.getTime())) return "\u2014";
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(timestamp);
  const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(timestamp);
  return day + ", " + time;
}


// Legacy assignment events included a synthetic status change. Keep the assignment
// and any other edits visible without changing the stored activity records.
function visibleActivities(activities) {
  return activities.flatMap((activity, index) => {
    if (!activity.changes?.length) return [activity];
    const previous = activities[index + 1];
    const assignmentUpdate = activity.description === "Lead status updated on assignment" ||
      (activity.description === "Lead information updated" &&
        previous?.action === "LEAD_ASSIGNED" && previous.description === "Lead assigned to a different team member" &&
        previous.performedBy?._id === activity.performedBy?._id &&
        previous.assignmentWorkspace === activity.assignmentWorkspace);
    const changes = activity.changes.filter(({ field, oldValue, newValue }) =>
      field !== "leadStatus" || (oldValue !== newValue && !(assignmentUpdate && newValue === "Assigned"))
    );
    return changes.length ? [{ ...activity, changes }] : [];
  });
}

function LeadActivityHistory({ leadId, scopedActivities }) {
  const { t, i18n } = useTranslation();
  const locale = leadLocale(i18n);

  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (Array.isArray(scopedActivities)) { setHistory(visibleActivities(scopedActivities)); setError(""); return undefined; }
    const controller = new AbortController();

    setHistory(null);
    setError("");

    getLeadActivities(leadId, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          const activities = Array.isArray(data) ? data : [];

          // Keep the latest activity at the top, preserving the API order for ties.
          const newestFirst = [...activities].sort(
            (a, b) =>
              new Date(b.createdAt).getTime() -
              new Date(a.createdAt).getTime()
          );

          setHistory(visibleActivities(newestFirst));
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setError({
            message: error.message,
            fallback: "activity.loadError",
          });
        }
      });

    return () => controller.abort();
  }, [leadId, scopedActivities]);

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-700">
        {leadErrorLabel(t, error)}
      </p>
    );
  }

  if (!history) {
    return (
      <p role="status" className="text-sm text-[#555149]">
        {t("activity.loading")}
      </p>
    );
  }

  if (!history.length) {
    return (
      <p className="text-sm text-[#555149]">
        {t("activity.empty")}
      </p>
    );
  }

  return (
    <ol className="list-none">
      {history.map((activity) => (
        <li
          key={activity._id}
          className="relative pb-5 pl-6 before:absolute before:top-2 before:-bottom-2 before:left-[3.5px] before:w-px before:bg-[#DED3BE] last:pb-0 last:before:hidden"
        >
          <span
            aria-hidden="true"
            className="absolute top-1 left-0 size-2 rounded-full bg-[#B99550]"
          />

          <div className="space-y-1">
            <p className="text-sm font-semibold leading-tight text-[#252525]">
              {activityTitle(activity, t)}
            </p>

            <p className="text-xs text-[#716B60]">
              {activity.performedBy?.name || t("activity.unknownUser")}

              {activity.performedBy?.role &&
                ` · ${leadValueLabel(t, "role", activity.performedBy.role)}`}

              {" · "}

              <time dateTime={activity.createdAt}>
                {activityTimestamp(activity.createdAt, locale)}
              </time>
            </p>

            {activity.description && (
              <p className="whitespace-pre-wrap break-words text-xs text-[#555149]">
                {activityDescription(activity, t)}
              </p>
            )}

            {activity.changes?.length > 0 && (
              <dl className="mt-2 space-y-1 rounded-lg border border-[#E4E0D8] bg-[#FAF9F6] p-3 text-xs text-[#555149]">
                {activity.changes.map(
                  ({ field, oldValue, newValue, _id }, index) => (
                    <div
                      key={_id || `${field}-${index}`}
                      className="break-words"
                    >
                      <dt className="inline font-medium text-[#252525]">
                        {leadFieldLabel(t, field)}:
                      </dt>

                      {" "}

                      <dd className="inline whitespace-pre-wrap">
                        <ActivityChangeValue activity={activity} field={field} oldValue={oldValue} newValue={newValue} t={t} locale={locale} />
                      </dd>
                    </div>
                  )
                )}
              </dl>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}



function LeadView({
  lead,
  onClose,
  onUpdate,
  onUpdateRequirements,
  user,
  teamData,
  assignmentAccess,
  managementAccess,
}) {
  const { t, i18n } = useTranslation();
  const dialog = useRef(null);
  const assignedId = assigneeId(lead.assignedSalesPerson);
  const actorRole = managementAccess?.role || user?.role;
  const ownLead = Boolean(user?.id) && String(assignedId) === String(user.id);
  const canManageOwned = !teamData && (actorRole === "Admin" || ownLead);
  const canEdit = canManageOwned && managementAccess?.update === true;
  const canAddNotes = canManageOwned && managementAccess?.addNotes === true;
  const canFollowUp = user?.role === "Sales Executive" && ownLead;
  const [followUpAccess, setFollowUpAccess] = useState(null);
  useEffect(() => {
    let active = true;
    const refresh = () => getFollowUpPermissions().then(({ data }) => { if (active) setFollowUpAccess(data); }).catch(() => { if (active) setFollowUpAccess(null); });
    refresh(); window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [user?.id, user?._id]);
  const followUpOwned = !teamData && (followUpAccess?.role === "Admin" || ownLead);
  const canViewFollowUps = followUpAccess?.view === true || (followUpOwned && followUpAccess?.create === true);
  const tabs = canViewFollowUps ? ["Overview", "Requirements", "Follow-up"] : ["Overview", "Requirements"];
  if (managementAccess?.viewActivity) tabs.push("Activity");
  if (teamData) tabs.push("Quotations");
  if (user?.role === "Admin") tabs.push("History");
  const [verifiedAssignmentScope, setVerifiedAssignmentScope] = useState(null);
  const { canAssign, checkTeamScope } = drawerAssignmentAccess({ actorRole, actorId: user?.id, assignedId, leadId: lead._id, assignmentAccess, hasUpdate: Boolean(onUpdate), teamData: Boolean(teamData), verifiedScope: verifiedAssignmentScope });
  const canEditRequirements = canManageOwned && managementAccess?.updateRequirements === true;
  const canEditStatus = canManageOwned && managementAccess?.updateStatus === true;
  const statusLocked = user?.role === "Sales Executive" && isSalesStatusLocked(lead.leadStatus);

  const [tab, setTab] = useState("Overview");
  useEffect(() => { if (tab === "Activity" && !managementAccess?.viewActivity) setTab("Overview"); }, [tab, managementAccess?.viewActivity]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [assignees, setAssignees] = useState([]);
  const [assigneeError, setAssigneeError] = useState("");
  const [assigneeAttempt, setAssigneeAttempt] = useState(0);
  const [requirementsFeedback, setRequirementsFeedback] = useState(null);
  const [requirementsVersion, setRequirementsVersion] = useState(0);
  const [workspaceHistory, setWorkspaceHistory] = useState([]);
  const [historyError, setHistoryError] = useState("");

  useEffect(() => {
    if (user?.role !== "Admin" || tab !== "History") return;
    const controller = new AbortController();
    setHistoryError("");
    getLeadWorkspaceHistory(lead._id, controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted) setWorkspaceHistory(data); })
      .catch(() => { if (!controller.signal.aborted) setHistoryError("leadDrawer.historyError"); });
    return () => controller.abort();
  }, [user?.role, tab, lead._id]);

  const [overviewDraft, setOverviewDraft] = useState({
    leadStatus: editableDisplayStatus(lead.leadStatus),
    assignedSalesPerson: assignedId || "",
    expectedStartDate: formatDateInput(lead.expectedStartDate),
    remarks: "",
  });

  useEffect(() => {
    setOverviewDraft({
      leadStatus: editableDisplayStatus(lead.leadStatus),
      assignedSalesPerson: assignedId || "",
      expectedStartDate: formatDateInput(lead.expectedStartDate),
      remarks: "",
    });
  }, [assignedId, lead.leadStatus, lead.expectedStartDate, lead.remarks]);

  useEffect(() => {
    if ((!canAssign && !checkTeamScope) || tab !== "Overview") return;
    const controller = new AbortController();
    setAssigneeError("");
    getDrawerAssignees(lead._id, controller.signal)
      .then(({ data }) => {
        if (!Array.isArray(data)) throw new Error("Invalid assignee data");
        if (!controller.signal.aborted) {
          setAssignees(data);
          if (checkTeamScope) setVerifiedAssignmentScope({ leadId: String(lead._id), assignedId: String(assignedId) });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          if (checkTeamScope) setVerifiedAssignmentScope(null);
          setAssigneeError({ message: error.message, fallback: "leads.errors.assignees" });
        }
      });
    return () => controller.abort();
  }, [canAssign, checkTeamScope, lead._id, assignedId, tab, assigneeAttempt]);

  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;

    element.showModal();
    document.body.style.overflow = "hidden";

    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const saveOverview = async () => {
    if ((!canEditStatus && !canAssign && !canEdit && !canAddNotes) || saving) return;

    setSaving(true);
    setFeedback(null);

    try {
      await onUpdate(lead._id, {
        ...(canEditStatus && !statusLocked && overviewDraft.leadStatus && overviewDraft.leadStatus !== lead.leadStatus && { leadStatus: overviewDraft.leadStatus }),
        ...(canAssign && overviewDraft.assignedSalesPerson !== assignedId && {
          assignedSalesPerson: overviewDraft.assignedSalesPerson,
        }),
        ...(canEdit && overviewDraft.expectedStartDate !== formatDateInput(lead.expectedStartDate) && { expectedStartDate: overviewDraft.expectedStartDate || null }),
        ...(canAddNotes && overviewDraft.remarks.trim() && { remarks: overviewDraft.remarks.trim() }),
      });
      setOverviewDraft((current) => ({ ...current, remarks: "" }));
      setFeedback({ key: "leadDrawer.updated" });
    } catch (error) {
      setFeedback({
        message: error.message, fallback: "leads.errors.update",
        error: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const saveRequirements = async (changes) => {
    if (!canEditRequirements || saving) return;
    if (!Object.keys(changes).length) {
      setRequirementsFeedback({ key: "requirements.noChanges" });
      return;
    }

    setSaving(true);
    setRequirementsFeedback(null);
    try {
      await onUpdateRequirements(lead._id, changes);
      setRequirementsVersion((version) => version + 1);
      setRequirementsFeedback({ key: "requirements.saved" });
    } catch (error) {
      setRequirementsFeedback({
        message: error.message, fallback: "requirements.saveError",
        error: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const navigateTabs = (event, index) => {
    const next = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];

    if (next === undefined) return;

    event.preventDefault();
    setTab(tabs[next]);
    dialog.current
      .querySelectorAll('[role="tab"]')[next]
      .focus();
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="lead-drawer-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-dvw max-w-xl border-l border-[#E4E0D8] bg-white p-0 shadow-2xl backdrop:bg-black/40"
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E4E0D8] px-4 py-4 sm:px-5">
          <div className="min-w-0">
            {teamData && <button type="button" onClick={onClose} className="mb-2 text-sm text-[#80683D] hover:underline">{t("leadDrawer.backAssigned")}</button>}
            <p className="text-xs font-semibold text-[#80683D]">
              {lead.leadNumber || t("leadDrawer.details")}
            </p>

            <h2
              id="lead-drawer-title"
              className="mt-1 break-words text-lg font-semibold text-[#252525]"
            >
              {lead.customerName}
            </h2>
          </div>

          <button
            type="button"
            aria-label={t("leadDrawer.close")}
            onClick={onClose}
            className="rounded-md p-1.5 text-[#555149] hover:bg-[#F3F0E7]"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div
          role="tablist"
          aria-label={t("leadDrawer.details")}
          className="flex shrink-0 gap-4 border-b border-[#E4E0D8] px-4 sm:px-5"
        >
          {tabs.map((name, index) => (
            <button
              key={name}
              id={`lead-tab-${name}`}
              type="button"
              role="tab"
              aria-selected={tab === name}
              aria-controls={`lead-panel-${name}`}
              tabIndex={tab === name ? 0 : -1}
              onClick={() => setTab(name)}
              onKeyDown={(event) => navigateTabs(event, index)}
              className={`border-b-2 px-1 py-3 text-sm font-medium ${
                tab === name
                  ? "border-[#B99550] text-[#80683D]"
                  : "border-transparent text-[#555149] hover:text-[#252525]"
              }`}
            >
              {t("leadDrawer.tabs." + name, { defaultValue: name })}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          <section
            id="lead-panel-Overview"
            role="tabpanel"
            aria-labelledby="lead-tab-Overview"
            hidden={tab !== "Overview"}
          >
            <LeadOverview
              lead={lead}
              saving={saving}
              canEdit={canEdit}
              canAddNotes={canAddNotes}
              canAssign={canAssign}
              canEditStatus={canEditStatus}
              isAdmin={actorRole === "Admin"}
              canFollowUp={canFollowUp}
              statusLocked={statusLocked}
              overviewDraft={overviewDraft}
              setOverviewDraft={setOverviewDraft}
              assignees={assignees}
              assigneeError={assigneeError}
              onRetryAssignees={() => setAssigneeAttempt((attempt) => attempt + 1)}
            />
          </section>

          <section
            id="lead-panel-Requirements"
            role="tabpanel"
            aria-labelledby="lead-tab-Requirements"
            hidden={tab !== "Requirements"}
          >
            {canEditRequirements ? (
              <LeadRequirementsForm
                key={requirementsVersion}
                lead={lead}
                onSave={saveRequirements}
                saving={saving}
              />
            ) : (
              <LeadRequirementsReadOnly lead={lead} />
            )}
          </section>

          {canViewFollowUps && <section id="lead-panel-Follow-up" role="tabpanel" aria-labelledby="lead-tab-Follow-up" hidden={tab !== "Follow-up"}>
            {tab === "Follow-up" && <LeadFollowUps lead={lead} user={{ ...user, role: followUpAccess?.role || user?.role }} access={followUpAccess} canManage={followUpOwned} scopedItems={teamData?.followUps} />}
          </section>}

          {managementAccess?.viewActivity && <section
            id="lead-panel-Activity"
            role="tabpanel"
            aria-labelledby="lead-tab-Activity"
            hidden={tab !== "Activity"}
          >
            {tab === "Activity" && <LeadActivityHistory leadId={lead._id} scopedActivities={teamData?.activities} />}
          </section>}

          {teamData && <section id="lead-panel-Quotations" role="tabpanel" aria-labelledby="lead-tab-Quotations" hidden={tab !== "Quotations"}>
            {teamData.quotations.length ? <ul className="space-y-4">{teamData.quotations.map((quotation) => <li key={quotation._id} className="rounded-lg border border-[#E4E0D8] p-4 text-sm">
              <p className="font-semibold">{quotation.quotationId || t("leadDrawer.quotation")} · {t(`leadDrawer.quotationStatus.${quotation.approvalStatus || "Pending"}`, { defaultValue: quotation.approvalStatus || "Pending" })}</p>
              <p className="mt-2">{t("leadDrawer.quoteFields.total")}: {quotation.totalEstimatedCost ?? "—"}</p>
              <dl className="mt-2 grid grid-cols-2 gap-2">{[["project", quotation.projectType], ["requirement", quotation.requirement], ["area", quotation.estimatedArea], ["subtotal", quotation.subtotal], ["discount", quotation.discountAmount], ["gst", quotation.totalGst], ["charges", quotation.additionalCharges]].map(([label, value]) => <div key={label}><dt className="text-[#858078]">{t(`leadDrawer.quoteFields.${label}`)}</dt><dd className="whitespace-pre-wrap">{value ?? "—"}</dd></div>)}</dl>
              {quotation.salespersonRemarks && <p className="mt-2 whitespace-pre-wrap">{t("leadDrawer.remarksLabel")}: {quotation.salespersonRemarks}</p>}
              {quotation.rejectionReason && <p className="mt-2 whitespace-pre-wrap">{t("leadDrawer.rejectionReason")}: {quotation.rejectionReason}</p>}
              {!!quotation.items?.length && <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[500px] text-left"><thead><tr>{["material", "quantity", "rate", "amount", "gst"].map(label => <th key={label} className="pr-3 py-1">{t(`leadDrawer.quoteFields.${label}`)}</th>)}</tr></thead><tbody>{quotation.items.map((item, index) => <tr key={item._id || index}>{[item.materialName, `${item.quantity ?? "—"} ${item.unitOfMeasurement || ""}`, item.estimatedRate, item.estimatedAmount, item.gstAmount].map((value, cell) => <td key={cell} className="pr-3 py-1">{value ?? "—"}</td>)}</tr>)}</tbody></table></div>}
              {!!quotation.approvalHistory?.length && <div className="mt-3"><p className="font-medium">{t("leadDrawer.approvalHistory")}</p><ul className="mt-1">{quotation.approvalHistory.map((entry, index) => <li key={index}>{entry.approverName || "—"} · {entry.approvedAt ? new Date(entry.approvedAt).toLocaleString(i18n.resolvedLanguage || "en") : "—"}</li>)}</ul></div>}
            </li>)}</ul> : <p className="text-sm text-[#858078]">{t("leadDrawer.noQuotations")}</p>}
          </section>}

          {user?.role === "Admin" && <section id="lead-panel-History" role="tabpanel" aria-labelledby="lead-tab-History" hidden={tab !== "History"}>
            {historyError && <p role="alert">{t(historyError)}</p>}
            {!historyError && workspaceHistory.length === 0 && <p>{t("leadDrawer.noPreviousAssignments")}</p>}
            {workspaceHistory.map((entry) => <details key={entry._id} className="mb-4 rounded-lg border border-[#E4E0D8] p-4">
              <summary>{t("leadDrawer.previousAssignment")} · {new Date(entry.createdAt).toLocaleString(i18n.resolvedLanguage || "en")}</summary>
              <p className="mt-3 whitespace-pre-wrap"><strong>{t("leadDrawer.remarksLabel")}:</strong> {entry.snapshot?.remarks || "—"}</p>
              <p className="mt-3 whitespace-pre-wrap"><strong>{t("leadDrawer.requirementLabel")}:</strong> {entry.snapshot?.requirementDescription || "—"}</p>
              <LeadRequirementsReadOnly lead={entry.snapshot || {}} />
            </details>)}
          </section>}
        </div>

        {tab === "Overview" && (canEditStatus || canAssign || canEdit || canAddNotes) && (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-[#E4E0D8] bg-[#FAF9F6] px-4 py-3 sm:px-5">
            {feedback && (
              <p
                role={feedback.error ? "alert" : "status"}
                className={`mr-auto text-xs ${feedback.error ? "text-red-700" : "text-[#555149]"}`}
              >
                {feedback.error ? leadErrorLabel(t, feedback) : t(feedback.key)}
              </p>
            )}

            <button
              type="button"
              className={primary}
              disabled={saving}
              onClick={saveOverview}
            >
              {t(saving ? "common.saving" : "leadDrawer.updateButton")}
            </button>
          </footer>
        )}

        {tab === "Requirements" && canEditRequirements && (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-[#E4E0D8] bg-[#FAF9F6] px-4 py-3 sm:px-5">
            {requirementsFeedback && (
              <p
                role={requirementsFeedback.error ? "alert" : "status"}
                className={`mr-auto text-xs ${requirementsFeedback.error ? "text-red-700" : "text-[#555149]"}`}
              >
                {requirementsFeedback.error ? leadErrorLabel(t, requirementsFeedback) : t(requirementsFeedback.key)}
              </p>
            )}

            <button
              type="submit"
              form="lead-requirements-form"
              className={primary}
              disabled={saving}
            >
              {t(saving ? "common.saving" : "requirements.save")}
            </button>
          </footer>
        )}
      </div>
    </dialog>
  );
}

export default LeadView;
