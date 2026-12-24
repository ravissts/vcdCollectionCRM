import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getQuotationById } from "../../services/quotationService";
import { savedSectionSummary } from "./detailsSummary";
import { quotationMessage, quotationUnit } from "./quotationUi";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const price = (value) => value == null || !Number.isFinite(Number(value)) ? "-" : currency.format(Number(value));
const show = (value) => value == null || value === "" ? "-" : String(value);

export default function QuotationDetails({ id, onClose }) {
  const { t, i18n } = useTranslation();
  const dialogRef = useRef(null);
  const [quotation, setQuotation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    getQuotationById(id, controller.signal)
      .then(({ data }) => { if (!controller.signal.aborted) { setQuotation(data); setError(""); } })
      .catch((requestError) => { if (!controller.signal.aborted) setError(requestError.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, reload]);
  useEffect(() => {
    const update = () => { if (document.visibilityState === "visible") setReload((current) => current + 1); };
    const timer = setInterval(update, 15000);
    window.addEventListener("focus", update);
    return () => { clearInterval(timer); window.removeEventListener("focus", update); };
  }, []);

  const createdDate = quotation?.createdAt ? new Date(quotation.createdAt) : null;
  const taxSummary = savedSectionSummary(quotation?.items);
  const fields = quotation ? [["id", quotation.quotationId], ["lead", quotation.leadId?.leadNumber], ["customer", quotation.customerName], ["project", quotation.projectType], ["requirement", quotation.requirement], ["area", quotation.estimatedArea], ["creator", quotation.createdBy?.name], ["date", createdDate && !Number.isNaN(createdDate.getTime()) ? createdDate.toLocaleString(i18n.language) : "-"], ["remarks", quotation.salespersonRemarks]] : [];
  return <dialog ref={dialogRef} aria-labelledby="quotation-details-title" onCancel={(event) => { event.preventDefault(); onClose(); }} className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-[850px] overflow-y-auto border-l border-[#E4E0D8] bg-[#FFFEFA] p-0 text-[#252525] shadow-xl backdrop:bg-black/50">
    <header className="flex justify-between border-b border-[#E4E0D8] p-5"><h2 id="quotation-details-title" className="text-lg font-semibold">{t("quotations.details")}</h2><button type="button" aria-label={t("quotations.close")} onClick={onClose}>×</button></header>
    <div className="space-y-5 p-5">{loading ? <p role="status">{t("quotations.loading")}</p> : error ? <p role="alert" className="text-red-700">{quotationMessage(t, error)}</p> : !quotation ? <p>{t("quotations.detailsEmpty")}</p> : <>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">{fields.map(([label, value]) => <div key={label}><dt className="text-[#858078]">{t(`quotations.${label}`)}</dt><dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">{show(value)}</dd></div>)}</dl>
      <section><h3 className="font-semibold">{t("quotations.status")}: {quotation.approvalStatus === "Rejected" ? t("quotationUi.rejected") : t(quotation.approvalStatus === "Approved" ? "quotations.approved" : "quotations.pending")}</h3>{quotation.approvalStatus === "Rejected" && <p className="mt-2 whitespace-pre-wrap text-sm">{t("quotationUi.rejectionReason")}: {show(quotation.rejectionReason)}</p>}<h4 className="mt-3 font-medium">{t("quotations.approvalHistory")}</h4>{quotation.approvalHistory?.length ? <ul className="mt-2 space-y-2 text-sm">{quotation.approvalHistory.map((entry, index) => <li key={`${entry.approvedAt}-${index}`}>{show(entry.approverName)} — {entry.approvedAt ? new Date(entry.approvedAt).toLocaleString(i18n.language) : "-"}</li>)}</ul> : <p className="mt-2 text-sm text-[#858078]">{t("quotations.noApprovalHistory")}</p>}</section>
      <h3 className="font-semibold">{t("quotations.items")}</h3><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-[#F3F0E7]"><tr>{["material", "unit", "quantity", "rate", "amount", "discount"].map((label) => <th key={label} className="px-3 py-2">{t(`quotations.${label}`)}</th>)}{taxSummary ? <><th className="px-3 py-2">{t("quotationUi.cgst")}</th><th className="px-3 py-2">{t("quotationUi.sgst")}</th></> : <th className="px-3 py-2">{t("quotations.gstAmount")}</th>}</tr></thead><tbody>{(quotation.items || []).map((item, index) => <tr key={item._id || index} className="border-b border-[#E4E0D8]"><td className="px-3 py-2">{show(item.materialName)}</td><td className="px-3 py-2">{show(quotationUnit(t, item.unitOfMeasurement))}</td><td className="px-3 py-2">{show(item.quantity)}</td><td className="px-3 py-2">{price(item.estimatedRate)}</td><td className="px-3 py-2">{price(item.estimatedAmount)}</td><td className="px-3 py-2">{price(item.allocatedDiscount)}</td>{taxSummary ? <><td className="px-3 py-2">{price(taxSummary.itemTaxes[index].cgst)}</td><td className="px-3 py-2">{price(taxSummary.itemTaxes[index].sgst)}</td></> : <td className="px-3 py-2">{price(item.gstAmount)}</td>}</tr>)}</tbody></table></div>
      <div className="rounded-lg bg-[#F3F0E7] p-4 text-sm">{taxSummary ? <>{["A", "B"].filter((key) => taxSummary.sections[key]).map((key) => <div key={key} className="mb-3"><p className="font-medium">{t(key === "A" ? "quotationUi.areaVolumeItems" : "quotationUi.fixedItems")}</p>{[["quotationUi.subtotalAfterDiscount", taxSummary.sections[key].subtotal], ["quotationUi.cgst", taxSummary.sections[key].cgst], ["quotationUi.sgst", taxSummary.sections[key].sgst], ["quotationUi.totalWithGst", taxSummary.sections[key].total]].map(([label, value]) => <p key={label} className="flex justify-between gap-3 py-1"><span>{t(label)}</span><strong>{price(value)}</strong></p>)}</div>)}</> : <>{[["subtotal", quotation.subtotal], ["totalGst", quotation.totalGst]].map(([label, value]) => <p key={label} className="flex justify-between gap-3 py-1"><span>{t(`quotations.${label}`)}</span><strong>{price(value)}</strong></p>)}<p className="text-[#858078]">{t("quotationUi.noTaxBreakdown")}</p></>}{[["discount", quotation.discountAmount], ["charges", quotation.additionalCharges], ["total", quotation.totalEstimatedCost]].map(([label, value]) => <p key={label} className="flex justify-between gap-3 py-1"><span>{t(`quotations.${label}`)}</span><strong>{price(value)}</strong></p>)}</div>
    </>}</div><footer className="border-t border-[#E4E0D8] p-4 text-right"><button type="button" onClick={onClose} className="rounded-lg border border-[#E4E0D8] px-4 py-2">{t("quotations.close")}</button></footer>
  </dialog>;
}
