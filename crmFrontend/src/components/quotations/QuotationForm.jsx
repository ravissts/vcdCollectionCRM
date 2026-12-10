import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAllLeads } from "../../services/leadService";
import { getAllMaterials } from "../../services/materialService";
import { createQuotation, updateQuotation } from "../../services/quotationService";
import { calculatePreview } from "./calculations";

const inputClass = "w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#B99550]";
const buttonClass = "rounded-lg border border-[#E4E0D8] px-3 py-2 text-sm text-[#252525] hover:bg-[#E9E1D1] disabled:opacity-50";
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const blankRow = () => ({ key: crypto.randomUUID(), category: "", materialId: "", quantity: "", estimatedRate: "" });

export default function QuotationForm({ user, quotation, onCancel, onCreated }) {
  const { t } = useTranslation();
  const isEditing = Boolean(quotation);
  const [leads, setLeads] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [leadId, setLeadId] = useState(() => quotation?.leadId?._id || quotation?.leadId || "");
  const [rows, setRows] = useState(() => quotation ? quotation.items.map((item) => ({ key: crypto.randomUUID(), itemId: item._id, category: item.materialCategory, materialId: String(item.materialId), quantity: String(item.quantity), estimatedRate: String(item.estimatedRate), snapshot: item })) : [blankRow()]);
  const [discount, setDiscount] = useState(() => String(quotation?.discountAmount ?? 0));
  const [charges, setCharges] = useState(() => String(quotation?.additionalCharges ?? 0));
  const [remarks, setRemarks] = useState(() => quotation?.salespersonRemarks || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    let current = true;
    const abort = new AbortController();
    Promise.all([isEditing ? Promise.resolve({ data: [] }) : getAllLeads(), getAllMaterials({ status: "Active" }, abort.signal)])
      .then(([leadResponse, materialResponse]) => {
        if (!current) return;
        const safeLeads = Array.isArray(leadResponse.data) ? leadResponse.data : [];
        setLeads(safeLeads.filter((lead) => String(lead.assignedSalesPerson?._id || lead.assignedSalesPerson || "") === String(user.id)));
        setMaterials((Array.isArray(materialResponse.data) ? materialResponse.data : []).filter((material) => material.materialStatus === "Active"));
      })
      .catch((requestError) => { if (current) setLoadError(requestError.message || t("quotations.loadError")); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; abort.abort(); };
  }, [user.id, retry, t, isEditing]);

  const selectedLead = quotation ? { leadNumber: quotation.leadId?.leadNumber, customerName: quotation.customerName, projectType: quotation.projectType, requirementDescription: quotation.requirement, requirements: { areaSqFt: quotation.estimatedArea } } : leads.find((lead) => lead._id === leadId);
  const categories = [...new Set([...materials.map((material) => material.materialCategory), ...rows.map((row) => row.snapshot?.materialCategory)].filter(Boolean))].sort();
  const populatedRows = rows.map((row) => ({ ...row, material: row.snapshot || materials.find((material) => material._id === row.materialId) }));
  const preview = calculatePreview(populatedRows.map((row) => ({ ...row, gstRate: row.material?.gstRate ?? "" })), discount, charges);

  function updateRow(key, changes) {
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...changes } : row));
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    if (!selectedLead || !preview || populatedRows.some((row) => !row.material || row.material.gstRate == null)) {
      setError(t("quotations.invalid"));
      return;
    }
    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const items = rows.map((row) => ({ ...(row.itemId ? { itemId: row.itemId } : { materialId: row.materialId }), quantity: Number(row.quantity), estimatedRate: Number(row.estimatedRate) }));
      const values = { items, discountAmount: Number(discount || 0), additionalCharges: Number(charges || 0), salespersonRemarks: remarks };
      if (quotation) await updateQuotation(quotation._id, { ...values, expectedVersion: quotation.__v ?? 0 });
      else await createQuotation({ ...values, leadId });
      onCreated();
    } catch (requestError) {
      setError(requestError.message || t("quotations.loadError"));
      submitting.current = false;
      setSaving(false);
    }
  }

  return <form onSubmit={submit} className="space-y-4 rounded-xl border border-[#E4E0D8] bg-[#FFFEFA] p-5">
    <h2 className="text-lg font-semibold text-[#252525]">{t(quotation ? "quotations.edit" : "quotations.create")}</h2>
    {loading ? <p role="status">{t("common.loading")}</p> : loadError ? <div role="alert" className="text-sm text-red-700">{loadError} <button type="button" className={buttonClass} onClick={() => { setLoading(true); setLoadError(""); setRetry((current) => current + 1); }}>{t("quotations.retry")}</button></div> : <>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <fieldset disabled={saving} className="space-y-4">
        {!quotation && <label className="block text-sm font-medium">{t("quotations.selectLead")}<select required className={`${inputClass} mt-1`} value={leadId} onChange={(event) => setLeadId(event.target.value)}><option value="">{t("quotations.choose")}</option>{leads.map((lead) => <option key={lead._id} value={lead._id}>{lead.leadNumber} — {lead.customerName}</option>)}</select></label>}
        {!quotation && !leads.length && <p className="text-sm text-[#858078]">{t("quotations.noLeads")}</p>}
        {selectedLead && <dl className="grid gap-3 rounded-lg bg-[#F3F0E7] p-4 text-sm sm:grid-cols-2">{[["lead", selectedLead.leadNumber], ["customer", selectedLead.customerName], ["project", selectedLead.projectType], ["requirement", selectedLead.requirementDescription], ["area", selectedLead.requirements?.areaSqFt]].map(([label, value]) => <div key={label}><dt className="text-[#858078]">{t(`quotations.${label}`)}</dt><dd className="break-words">{value ?? "-"}</dd></div>)}</dl>}
        <h3 className="font-semibold">{t("quotations.items")}</h3>
        {!materials.length && <p className="text-sm text-[#858078]">{t("quotations.noMaterials")}</p>}
        {populatedRows.map((row, index) => <div key={row.key} className="grid gap-3 rounded-lg border border-[#E4E0D8] p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs text-[#858078]">{t("quotations.category")}<select className={`${inputClass} mt-1`} value={row.category} onChange={(event) => updateRow(row.key, { category: event.target.value, materialId: "", estimatedRate: "", itemId: null, snapshot: null })}><option value="">{t("quotations.choose")}</option>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
          <label className="text-xs text-[#858078]">{t("quotations.material")}<select required className={`${inputClass} mt-1`} value={row.materialId} onChange={(event) => { const material = materials.find((item) => item._id === event.target.value); updateRow(row.key, { materialId: event.target.value, itemId: null, snapshot: null, estimatedRate: material?.sellingPrice == null ? "" : String(material.sellingPrice) }); }}><option value="">{t("quotations.choose")}</option>{row.snapshot && <option value={row.materialId}>{row.snapshot.materialName}</option>}{materials.filter((material) => material.materialCategory === row.category && (!row.snapshot || material._id !== row.materialId)).map((material) => <option key={material._id} value={material._id}>{material.materialName}</option>)}</select></label>
          <label className="text-xs text-[#858078]">{t("quotations.quantity")}<input required type="number" min="0" step="any" className={`${inputClass} mt-1`} value={row.quantity} onChange={(event) => updateRow(row.key, { quantity: event.target.value })} /></label>
          <label className="text-xs text-[#858078]">{t("quotations.rate")}<input required type="number" min="0" step="any" className={`${inputClass} mt-1`} value={row.estimatedRate} onChange={(event) => updateRow(row.key, { estimatedRate: event.target.value })} /></label>
          <p className="text-sm">{t("quotations.unit")}: {row.material?.unitOfMeasurement || "-"}</p><p className="text-sm">{t("quotations.amount")}: {preview ? currency.format(preview.rows[index].amount) : "-"}</p><p className="text-sm">{t("quotations.gstRate")}: {row.material?.gstRate == null ? "-" : `${row.material.gstRate}%`}</p><p className="text-sm">{t("quotations.gstAmount")}: {preview ? currency.format(preview.rows[index].gst) : "-"}</p>
          {row.material && row.material.gstRate == null && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{t("quotations.missingGst")}</p>}
          {row.material?.specifications && Object.keys(row.material.specifications).length > 0 && <p className="break-words text-xs text-[#858078] sm:col-span-2 lg:col-span-3">{Object.entries(row.material.specifications).map(([key, value]) => `${key}: ${typeof value === "object" ? JSON.stringify(value) : value}`).join(" · ")}</p>}
          <button type="button" className={buttonClass} onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}>{t("quotations.remove")}</button>
        </div>)}
        <button type="button" className={buttonClass} onClick={() => setRows((current) => [...current, blankRow()])}>{t("quotations.addRow")}</button>
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">{t("quotations.discount")}<input type="number" min="0" step="any" className={`${inputClass} mt-1`} value={discount} onChange={(event) => setDiscount(event.target.value)} /></label><label className="text-sm">{t("quotations.charges")}<input type="number" min="0" step="any" className={`${inputClass} mt-1`} value={charges} onChange={(event) => setCharges(event.target.value)} /></label></div>
        <label className="block text-sm">{t("quotations.remarks")}<textarea className={`${inputClass} mt-1`} rows={3} value={remarks} onChange={(event) => setRemarks(event.target.value)} /></label>
        <div className="rounded-lg bg-[#F3F0E7] p-4 text-sm"><p className="mb-2 text-[#858078]">{t("quotations.previewNote")}</p>{preview ? [["subtotal", preview.subtotal], ["discount", preview.discount], ["totalGst", preview.totalGst], ["charges", preview.charges], ["total", preview.total]].map(([label, value]) => <p key={label} className="flex justify-between gap-4 py-1"><span>{t(`quotations.${label}`)}</span><strong>{currency.format(value)}</strong></p>) : <p>{t("quotations.previewUnavailable")}</p>}</div>
      </fieldset>
    </>}
    <div className="flex justify-end gap-2"><button type="button" className={buttonClass} disabled={saving} onClick={onCancel}>{t("common.cancel")}</button><button type="submit" className={`${buttonClass} bg-[#24231F] text-white`} disabled={loading || Boolean(loadError) || saving}>{saving ? t("common.saving") : t("quotations.save")}</button></div>
  </form>;
}
