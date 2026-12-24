import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAllQuotations, getQuotationById, getQuotationPermissions, approveQuotation, rejectQuotation, deleteQuotation, downloadQuotationPdf } from "../services/quotationService";
import QuotationForm from "../components/quotations/QuotationForm";
import QuotationDetails from "../components/quotations/QuotationDetails";
import { quotationMessage } from "../components/quotations/quotationUi";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const buttonClass = "rounded-lg border border-[#E4E0D8] px-3 py-2 text-sm text-[#252525] hover:bg-[#E9E1D1] disabled:opacity-50";

export function quotationActions(access, quotation) {
  const role = access?.role;
  const supported = ["Admin", "Team Leader", "Sales Executive"].includes(role);
  return {
    create: supported && access?.addEstimates === true,
    edit: supported && access?.addEstimates === true && (role === "Admin" || quotation?.canEdit === true),
    review: ["Admin", "Team Leader"].includes(role) && access?.reviewEstimates === true,
  };
}

export default function Quotations({ user, notificationRecord }) {
  const { t, i18n } = useTranslation();
  const [quotations, setQuotations] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState("");
  const [project, setProject] = useState("");
  const [creating, setCreating] = useState(false);
  const [viewId, setViewId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [pending, setPending] = useState(false);
  const [access, setAccess] = useState(null);
  useEffect(() => {
    let active = true;
    const refreshPermissions = () => getQuotationPermissions().then(({ data }) => { if (active) setAccess(data); }).catch(() => { if (active) setAccess(null); });
    refreshPermissions();
    window.addEventListener("focus", refreshPermissions);
    return () => { active = false; window.removeEventListener("focus", refreshPermissions); };
  }, [user?.id, user?._id]);
  const currentUser = { ...user, role: access?.role || user?.role };
  const canCreate = quotationActions(access).create;
  useEffect(() => { if (notificationRecord?.type === "quotation") setViewId(notificationRecord.id); }, [notificationRecord]);
  useEffect(() => {
    const controller = new AbortController();
    getAllQuotations(controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted) setQuotations(Array.isArray(data) ? data : []); })
      .catch((requestError) => { if (!controller.signal.aborted) setError(requestError.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [reload]);
  function refresh() { setLoading(true); setError(""); setReload((current) => current + 1); }
  useEffect(() => {
    const update = () => { if (document.visibilityState === "visible") setReload((current) => current + 1); };
    const timer = setInterval(update, 15000);
    window.addEventListener("focus", update);
    return () => { clearInterval(timer); window.removeEventListener("focus", update); };
  }, []);
  async function action(quotation, kind) {
    if (pending) return;
    const permissions = quotationActions(access, quotation);
    if ((kind === "edit" && !permissions.edit) || (["approve", "reject"].includes(kind) && !permissions.review)) return;
    if (kind === "delete" && !window.confirm(t("quotations.confirmDelete"))) return;
    const reason = kind === "reject" ? window.prompt(t("quotationUi.enterRejection")) : null;
    if (kind === "reject" && (!reason || !reason.trim())) return;
    setPending(true); setError("");
    try {
      if (kind === "edit") {
        const { data } = await getQuotationById(quotation._id);
        setEditing(data);
      } else if (kind === "pdf") {
        const blob = await downloadQuotationPdf(quotation._id);
        const url = URL.createObjectURL(blob);
        try {
          const link = document.createElement("a");
          link.href = url;
          link.download = "quotation.pdf";
          document.body.appendChild(link);
          link.click();
          link.remove();
        } finally { URL.revokeObjectURL(url); }
      } else {
        if (kind === "approve") await approveQuotation(quotation._id, quotation.__v ?? 0);
        else if (kind === "reject") await rejectQuotation(quotation._id, quotation.__v ?? 0, reason.trim());
        else await deleteQuotation(quotation._id, quotation.__v ?? 0);
        refresh();
        setNotice(kind === "reject" ? "quotationUi.rejectedMessage" : kind === "approve" ? "quotations.approvedMessage" : "quotations.deletedMessage");
      }
    } catch (requestError) { setError(requestError.message); }
    finally { setPending(false); }
  }
  const projects = [...new Set((quotations || []).map((quotation) => quotation.projectType).filter(Boolean))].sort();
  const shown = (quotations || []).filter((quotation) => (!project || quotation.projectType === project) && [quotation.quotationId, quotation.leadId?.leadNumber, quotation.customerName].some((value) => String(value || "").toLowerCase().includes(search.trim().toLowerCase())));
  return <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-xl font-semibold">{t("quotations.title")}</h1><p className="text-sm text-[#858078]">{t("quotations.description")}</p></div><div className="flex gap-2"><button type="button" onClick={refresh} disabled={loading} className={buttonClass}>{t("quotations.refresh")}</button>{canCreate && !creating && <button type="button" onClick={() => setCreating(true)} className={`${buttonClass} bg-[#24231F] text-white`}>+ {t("quotations.create")}</button>}</div></div>
    {notice && <p role="status" className="rounded-lg border border-[#E4E0D8] bg-[#FFFEFA] p-3 text-sm">{t(notice)}</p>}
    {creating && canCreate && <QuotationForm user={currentUser} onCancel={() => setCreating(false)} onCreated={() => { setCreating(false); refresh(); setNotice("quotations.saved"); }} />}
    {editing && quotationActions(access, editing).edit && <QuotationForm key={editing._id} user={currentUser} quotation={editing} onCancel={() => setEditing(null)} onCreated={() => { setEditing(null); refresh(); setNotice("quotations.updated"); }} />}
    <div className="flex flex-wrap gap-3 rounded-xl border border-[#E4E0D8] bg-[#FFFEFA] p-4"><input aria-label={t("quotations.search")} placeholder={t("quotations.search")} value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-[220px] flex-1 rounded-lg border border-[#E4E0D8] px-3 py-2 text-sm" /><select aria-label={t("quotations.project")} value={project} onChange={(event) => setProject(event.target.value)} className="rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm"><option value="">{t("quotations.allProjects")}</option>{projects.map((value) => <option key={value}>{value}</option>)}</select></div>
    {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{quotationMessage(t, error)} <button type="button" onClick={refresh} className={buttonClass}>{t("quotations.retry")}</button></div>}
    <section className="overflow-hidden rounded-xl border border-[#E4E0D8] bg-white">
      {loading ? <p role="status" className="p-6">{t("quotations.loading")}</p> : quotations && !shown.length ? <p className="p-6 text-sm text-[#858078]">{t("quotations.empty")}</p> : quotations && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left">
            <thead className="bg-[#F3F0E7]"><tr>{["id", "lead", "customer", "project", "total", "date", "status", "actions"].map((label) => <th scope="col" key={label} className="whitespace-nowrap px-3 py-3 text-xs font-semibold text-[#555149]">{t(`quotations.${label}`)}</th>)}</tr></thead>
            <tbody className="divide-y divide-[#E4E0D8]">{shown.map((quotation) => {
              const createdDate = quotation.createdAt ? new Date(quotation.createdAt) : null;
              const { edit: canEdit, review: canReview } = quotationActions(access, quotation);
              return <tr key={quotation._id} className="transition-colors hover:bg-[#FAF9F6]">
                <td className="px-3 py-3 text-sm font-medium text-[#252525]">{quotation.quotationId || "-"}</td>
                <td className="px-3 py-3 text-sm text-[#555149]">{quotation.leadId?.leadNumber || "-"}</td>
                <td className="px-3 py-3 text-sm text-[#252525]">{quotation.customerName || "-"}</td>
                <td className="px-3 py-3 text-sm text-[#555149]">{quotation.projectType || "-"}</td>
                <td className="px-3 py-3 text-sm text-[#555149]">{quotation.totalEstimatedCost == null ? "-" : currency.format(quotation.totalEstimatedCost)}</td>
                <td className="px-3 py-3 text-sm text-[#555149]">{createdDate && !Number.isNaN(createdDate.getTime()) ? createdDate.toLocaleDateString(i18n.language) : "-"}</td>
                <td className="px-3 py-3 text-sm text-[#555149]">{quotation.approvalStatus === "Rejected" ? t("quotationUi.rejected") : t(quotation.approvalStatus === "Approved" ? "quotations.approved" : "quotations.pending")}{user?.role === "Sales Executive" && quotation.everApproved && <span className="block text-xs">{t("quotations.locked")}</span>}</td>
                <td className="px-3 py-3"><div className="flex items-center gap-3 whitespace-nowrap text-sm">
                  <button type="button" className="text-[#555149] hover:text-[#A1844B]" onClick={() => setViewId(quotation._id)}>{t("common.view")}</button>
                  {canEdit && <button type="button" disabled={pending} className="text-[#555149] hover:text-[#A1844B] disabled:opacity-50" onClick={() => action(quotation, "edit")}>{t("common.edit")}</button>}
                  {["Admin", "Team Leader", "Sales Executive"].includes(user?.role) && quotation.approvalStatus === "Approved" && <button type="button" disabled={pending} className="text-[#555149] hover:text-[#A1844B] disabled:opacity-50" onClick={() => action(quotation, "pdf")}>{t("quotations.downloadPdf")}</button>}
                  {canReview && quotation.approvalStatus !== "Approved" && <button type="button" disabled={pending} className="text-[#555149] hover:text-[#A1844B] disabled:opacity-50" onClick={() => action(quotation, "approve")}>{t("quotations.approve")}</button>}
                  {canReview && quotation.approvalStatus === "Pending" && <button type="button" disabled={pending} className="text-[#555149] hover:text-red-700 disabled:opacity-50" onClick={() => action(quotation, "reject")}>{t("quotationUi.reject")}</button>}
                  {user?.role === "Admin" && <button type="button" disabled={pending} className="text-[#858078] hover:text-red-700 disabled:opacity-50" onClick={() => action(quotation, "delete")}>{t("common.delete")}</button>}
                </div></td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      )}
    </section>
    {viewId && <QuotationDetails id={viewId} onClose={() => setViewId(null)} />}
  </div>;
}
