
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { getLeadAssignees } from "../../services/userService";
import LeadRequirementsForm from "./LeadRequirementsForm";

const tabs = ["Overview", "Requirements", "Activity"];

const standardStatuses = [
  "New",
  "Follow-up",
  "Converted",
  "Lost",
  "Closed",
];

const date = (value) =>
  value ? new Date(value).toLocaleDateString("en-IN") : "";

const formatDateInput = (value) => {
  if (!value) return "";
  return String(value).slice(0, 10);
};

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const input =
  "mt-1.5 w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] outline-none focus:border-[#B99550] disabled:opacity-60";

const primary =
  "rounded-lg bg-[#24231F] px-4 py-2 text-sm font-medium text-white hover:bg-[#302F2D] disabled:opacity-50";

function LeadOverview({
  lead,
  statuses,
  salesPeople,
  directoryError,
  saving,
  save,
  assignedId,
  selectedAssignee,
  setSelectedAssignee,
  isSalesExecutive,
  overviewDraft,
  setOverviewDraft,
}) {
  const statusOptions = [
    ...new Set(
      [...standardStatuses, ...statuses, lead.leadStatus].filter(Boolean)
    ),
  ];

  const updateDraft = (field, value) => {
    setOverviewDraft((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const sections = [
    [
      "Customer Information",
      [
        ["Mobile Number", lead.mobileNumber],
        ["Email Address", lead.emailAddress],
        ["Alternate Contact", lead.alternateContactNumber],
        ["Location / City", lead.city],
      ],
    ],
    [
      "Project Information",
      [
        ["Property Type", lead.propertyType],
        ["Project Type", lead.projectType],
        [
          "Estimated Budget",
          lead.estimatedProjectBudget != null
            ? currency.format(lead.estimatedProjectBudget)
            : "",
        ],
        ["Expected Start Date", date(lead.expectedStartDate)],
        ["Requirement / Description", lead.requirementDescription],
      ],
    ],
    [
      "Lead Information",
      [
        ["Lead Source", lead.leadSource],
        ["Lead Priority", lead.leadPriority],
        ["Date of Enquiry", date(lead.enquiryDate)],
        ["Remarks / Notes", lead.remarks],
      ],
    ],
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 rounded-lg border border-[#E4E0D8] bg-[#FAF9F6] p-3 sm:grid-cols-2">
        <label className="text-xs font-medium text-[#555149]">
          Lead Status

          <select
            className={input}
            value={
              isSalesExecutive
                ? overviewDraft.leadStatus
                : lead.leadStatus || ""
            }
            disabled={saving}
            onChange={(event) =>
              isSalesExecutive
                ? updateDraft("leadStatus", event.target.value)
                : save(
                    { leadStatus: event.target.value },
                    "Lead status updated."
                  )
            }
          >
            <option value="">No status</option>

            {statusOptions.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>

        {!isSalesExecutive && (
          <div className="text-xs font-medium text-[#555149]">
            <label htmlFor="lead-assigned-to">Assigned To</label>

            <select
              id="lead-assigned-to"
              className={input}
              value={selectedAssignee}
              disabled={saving || !salesPeople}
              onChange={(event) =>
                setSelectedAssignee(event.target.value)
              }
            >
              <option value="">Unassigned</option>

              {assignedId &&
                !salesPeople?.some(
                  (person) => person._id === assignedId
                ) && (
                  <option value={assignedId}>
                    {lead.assignedSalesPerson?.name || assignedId}
                  </option>
                )}

              {salesPeople?.map((person) => (
                <option key={person._id} value={person._id}>
                  {person.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {!isSalesExecutive && directoryError && (
          <p
            role="alert"
            className="text-xs text-red-700 sm:col-span-2"
          >
            {directoryError}
          </p>
        )}

        {!isSalesExecutive && !salesPeople && !directoryError && (
          <p
            role="status"
            className="text-xs text-[#555149] sm:col-span-2"
          >
            Loading sales team…
          </p>
        )}
      </div>

      {sections.map(([heading, fields]) => (
        <section
          key={heading}
          className="border-b border-[#E4E0D8] pb-4 last:border-b-0"
        >
          <h3 className="mb-3 text-sm font-semibold text-[#252525]">
            {heading}
          </h3>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {fields.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-[#858078]">
                  {label}
                </dt>

                <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-[#252525]">
                  {value || "—"}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}

      {isSalesExecutive && (
        <section className="space-y-4 rounded-lg border border-[#E4E0D8] p-4">
          <div>
            <h3 className="text-sm font-semibold text-[#252525]">
              Update Lead Information
            </h3>

            <p className="mt-1 text-xs text-[#858078]">
              Update the estimated budget, expected start date and notes.
            </p>
          </div>

          <label className="block text-xs font-medium text-[#555149]">
            Estimated Project Budget

            <input
              type="number"
              min="0"
              className={input}
              value={overviewDraft.estimatedProjectBudget}
              disabled={saving}
              placeholder="Enter estimated budget"
              onChange={(event) =>
                updateDraft(
                  "estimatedProjectBudget",
                  event.target.value
                )
              }
            />
          </label>

          <label className="block text-xs font-medium text-[#555149]">
            Expected Start Date

            <input
              type="date"
              className={input}
              value={overviewDraft.expectedStartDate}
              disabled={saving}
              onChange={(event) =>
                updateDraft("expectedStartDate", event.target.value)
              }
            />
          </label>

          <label className="block text-xs font-medium text-[#555149]">
            Remarks / Notes

            <textarea
              rows={3}
              className={input}
              value={overviewDraft.remarks}
              disabled={saving}
              placeholder="Add customer discussion notes..."
              onChange={(event) =>
                updateDraft("remarks", event.target.value)
              }
            />
          </label>
        </section>
      )}
    </div>
  );
}

function LeadView({
  lead,
  onClose,
  onUpdate,
  statuses,
  user,
}) {
  const dialog = useRef(null);
  const salesRequest = useRef(null);

  const isSalesExecutive = user?.role === "Sales Executive";

  const [tab, setTab] = useState("Overview");
  const [pendingAssignee, setPendingAssignee] = useState(null);
  const [salesPeople, setSalesPeople] = useState(null);
  const [directoryError, setDirectoryError] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [requirementsVersion, setRequirementsVersion] = useState(0);

  const assignedId =
    lead.assignedSalesPerson?._id ??
    lead.assignedSalesPerson ??
    "";

  const selectedAssignee = pendingAssignee ?? assignedId;

  const [overviewDraft, setOverviewDraft] = useState({
    leadStatus: lead.leadStatus || "",
    estimatedProjectBudget: lead.estimatedProjectBudget ?? "",
    expectedStartDate: formatDateInput(lead.expectedStartDate),
    remarks: lead.remarks || "",
  });

  useEffect(() => {
    setOverviewDraft({
      leadStatus: lead.leadStatus || "",
      estimatedProjectBudget: lead.estimatedProjectBudget ?? "",
      expectedStartDate: formatDateInput(lead.expectedStartDate),
      remarks: lead.remarks || "",
    });
  }, [lead]);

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

  useEffect(() => {
    if (isSalesExecutive) return;

    let active = true;

    salesRequest.current ??= getLeadAssignees();

    salesRequest.current
      .then(({ data }) => {
        if (active) setSalesPeople(data);
      })
      .catch(() => {
        if (active) {
          setDirectoryError("Unable to load the sales team.");
        }
      });

    return () => {
      active = false;
    };
  }, [isSalesExecutive]);

  const save = async (changes, message) => {
    setSaving(true);
    setFeedback(null);

    try {
      await onUpdate(lead._id, changes);
      setFeedback({ message });
      return true;
    } catch (error) {
      setFeedback({
        message: error.message || "Unable to update lead.",
        error: true,
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveExecutiveOverview = async () => {
    const changes = {
      leadStatus: overviewDraft.leadStatus,
      estimatedProjectBudget:
        overviewDraft.estimatedProjectBudget === ""
          ? null
          : Number(overviewDraft.estimatedProjectBudget),
      expectedStartDate: overviewDraft.expectedStartDate || null,
      remarks: overviewDraft.remarks,
    };

    if (
      changes.estimatedProjectBudget !== null &&
      (!Number.isFinite(changes.estimatedProjectBudget) ||
        changes.estimatedProjectBudget < 0)
    ) {
      setFeedback({
        message: "Please enter a valid estimated budget.",
        error: true,
      });
      return;
    }

    const success = await save(
      changes,
      "Lead information updated successfully."
    );

    if (success) {
      setOverviewDraft((previous) => ({
        ...previous,
        ...changes,
        estimatedProjectBudget:
          changes.estimatedProjectBudget ?? "",
        expectedStartDate: changes.expectedStartDate ?? "",
      }));
    }
  };

  const saveRequirements = async (requirements) => {
    if (!Object.keys(requirements).length) {
      setFeedback({ message: "No changes to save." });
      return;
    }

    if (
      await save(
        { requirements },
        "Requirements saved."
      )
    ) {
      setRequirementsVersion((version) => version + 1);
    }
  };

  const updateAssignment = async () => {
    if (
      await save(
        { assignedSalesPerson: selectedAssignee || null },
        "Assignment updated."
      )
    ) {
      setPendingAssignee(null);
    }
  };

  const setSelectedAssignee = (value) => {
    setPendingAssignee(value);
    setFeedback(null);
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
            <p className="text-xs font-semibold text-[#80683D]">
              {lead.leadNumber || "Lead details"}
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
            aria-label="Close lead details"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#555149] hover:bg-[#F3F0E7]"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <div
          role="tablist"
          aria-label="Lead details"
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
              {name}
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
              statuses={statuses}
              salesPeople={salesPeople}
              directoryError={directoryError}
              saving={saving}
              save={save}
              assignedId={assignedId}
              selectedAssignee={selectedAssignee}
              setSelectedAssignee={setSelectedAssignee}
              isSalesExecutive={isSalesExecutive}
              overviewDraft={overviewDraft}
              setOverviewDraft={setOverviewDraft}
            />
          </section>

          <section
            id="lead-panel-Requirements"
            role="tabpanel"
            aria-labelledby="lead-tab-Requirements"
            hidden={tab !== "Requirements"}
          >
            <LeadRequirementsForm
              key={requirementsVersion}
              requirements={lead.requirements}
              onSave={saveRequirements}
              saving={saving}
            />
          </section>

          <section
            id="lead-panel-Activity"
            role="tabpanel"
            aria-labelledby="lead-tab-Activity"
            hidden={tab !== "Activity"}
          >
            <p className="rounded-lg border border-[#E4E0D8] bg-[#FAF9F6] px-4 py-3 text-sm text-[#555149]">
              Lead activity tracking is not available yet.
            </p>
          </section>
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-[#E4E0D8] bg-[#FAF9F6] px-4 py-3 sm:px-5">
          {feedback && (
            <p
              role={feedback.error ? "alert" : "status"}
              className={`mr-auto text-xs ${
                feedback.error
                  ? "text-red-700"
                  : "text-[#555149]"
              }`}
            >
              {feedback.message}
            </p>
          )}

          {tab === "Overview" && !isSalesExecutive && (
            <button
              type="button"
              className={primary}
              disabled={
                saving ||
                !salesPeople ||
                selectedAssignee === assignedId
              }
              onClick={updateAssignment}
            >
              Update Lead
            </button>
          )}

          {tab === "Overview" && isSalesExecutive && (
            <button
              type="button"
              className={primary}
              disabled={saving}
              onClick={saveExecutiveOverview}
            >
              {saving ? "Saving…" : "Save Changes"}
            </button>
          )}

          {tab === "Requirements" && (
            <button
              type="submit"
              form="lead-requirements-form"
              className={primary}
              disabled={saving}
            >
              {saving ? "Saving…" : "Save Requirements"}
            </button>
          )}
        </footer>
      </div>
    </dialog>
  );
}

export default LeadView;
