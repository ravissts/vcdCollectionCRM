import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getAllLeads } from "../../services/leadService";
import { getAllMaterials } from "../../services/materialService";
import { createQuotation, updateQuotation } from "../../services/quotationService";
import { calculatePreview, calculateMaterialRate, supportedConfiguration, measurementQuantity, measurementOperands, calculateQuotationMeasurement, calculateItemAmount, materialMeasurementDefaults, updateQuotationMeasurement } from "./calculations";
import { billingUnits } from "../materials/measurementCalculation";
import { categoriesFromMaterials, subcategoriesFromMaterials, activeMaterialsForSelection } from "./categoryOptions";
import { quotationMessage, quotationUnit } from "./quotationUi";
import { localizeMaterialValidity } from "../materials/materialUi";

const inputClass = "w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#B99550]";
const buttonClass = "rounded-lg border border-[#E4E0D8] px-3 py-2 text-sm text-[#252525] hover:bg-[#E9E1D1] disabled:opacity-50";
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const blankRow = () => ({ key: crypto.randomUUID(), category: "", subcategory: "", materialId: "", quantity: "", estimatedRate: "", direct: true, calculationMethod: "", unitOfMeasurement: "", dimensionUnit: "", measurementValues: {} });

export default function QuotationForm({ user, quotation, onCancel, onCreated }) {
  const { t } = useTranslation();
  const formRef = useRef(null);
  useEffect(() => {
    for (const field of Array.from(formRef.current?.elements || [])) if (field.validity?.customError) localizeMaterialValidity(field, t);
  }, [t]);
  const isEditing = Boolean(quotation);
  const [leads, setLeads] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [leadId, setLeadId] = useState(() => quotation?.leadId?._id || quotation?.leadId || "");
  const [rows, setRows] = useState(() => quotation ? quotation.items.map((item) => ({ key: crypto.randomUUID(), itemId: item._id, category: item.materialCategory, subcategory: item.materialSubcategory || "", materialId: String(item.materialId), quantity: String(item.quantity), estimatedRate: String(item.estimatedRate), snapshot: item, config: item.measurementSnapshot, direct: item.measurementSnapshot?.calculationVersion === 3, calculationMethod: item.measurementSnapshot?.calculationMethod || "", dimensionUnit: item.measurementSnapshot?.dimensionUnit || "", unitOfMeasurement: item.unitOfMeasurement || "", measurementValues: { ...(item.measurementSnapshot?.calculationVersion === 3 && item.measurementSnapshot?.calculationMethod !== "FIXED" ? { requiredQuantity: "1" } : {}), ...Object.fromEntries(Object.entries(item.measurementValues || {}).map(([key, value]) => [key, String(value)])) } })) : [blankRow()]);
  const [discount, setDiscount] = useState(() => String(quotation?.discountAmount ?? 0));
  const [charges, setCharges] = useState(() => String(quotation?.additionalCharges ?? 0));
  const [remarks, setRemarks] = useState(() => quotation?.salespersonRemarks || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    let current = true;
    const abort = new AbortController();
    Promise.all([
      isEditing ? Promise.resolve({ data: [] }) : getAllLeads(),
      getAllMaterials({}, abort.signal),
    ])
      .then(([leadResponse, materialResponse]) => {
        if (!current) return;
        const safeLeads = Array.isArray(leadResponse.data) ? leadResponse.data : [];
        setLeads(user.role === "Admin" ? safeLeads : safeLeads.filter((lead) => String(lead.assignedSalesPerson?._id || lead.assignedSalesPerson || "") === String(user.id)));
        setMaterials(Array.isArray(materialResponse.data) ? materialResponse.data : []);
      })
      .catch((requestError) => { if (current) setLoadError(requestError.message || "quotations.loadError"); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; abort.abort(); };
  }, [user.id, user.role, retry, isEditing]);

  const selectedLead = quotation ? { leadNumber: quotation.leadId?.leadNumber, customerName: quotation.customerName, projectType: quotation.projectType, requirementDescription: quotation.requirement, requirements: { areaSqFt: quotation.estimatedArea } } : leads.find((lead) => lead._id === leadId);
  const categories = categoriesFromMaterials(materials);
  const activeMaterials = materials.filter((material) => material.materialStatus === "Active");
  const populatedRows = rows.map((row) => {
    const currentMaterial = materials.find((material) => material._id === row.materialId);
    const total = row.direct ? calculateQuotationMeasurement(row).total : null;
    return { ...row, ...(row.direct ? { quantity: total == null ? "" : String(total) } : {}), subcategory: row.subcategory || (row.itemId ? currentMaterial?.materialSubcategory || "" : ""), material: row.snapshot || currentMaterial };
  });
  const sectionGst = !quotation || quotation.items.every((item) => item.measurementSnapshot?.sectionGst);
  const preview = calculatePreview(populatedRows.map((row) => ({ ...row, gstRate: row.material?.gstRate ?? "" })), discount, charges, { sectionGst });
  const rowAmounts = populatedRows.map((row) => calculateItemAmount(row.quantity, row.estimatedRate));

  function updateRow(key, changes) {
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...changes } : row));
  }

  function resetSelection(row, changes) {
    updateRow(row.key, { ...changes, materialId: "", estimatedRate: "", quantity: "", itemId: null, snapshot: null, config: null, configState: "", direct: true, calculationMethod: "", unitOfMeasurement: "", dimensionUnit: "", measurementValues: {} });
  }

  function selectCategory(row, categoryName) {
    resetSelection(row, { category: categoryName, subcategory: "" });
  }

  function selectSubcategory(row, subcategoryName) {
    resetSelection(row, { subcategory: subcategoryName });
  }

  function selectMaterial(row, materialId) {
    const material = activeMaterials.find((item) => item._id === materialId);
    updateRow(row.key, { materialId, itemId: null, snapshot: null, config: null, configState: "", direct: true, ...materialMeasurementDefaults(material), quantity: "", estimatedRate: material ? String(calculateMaterialRate(material.purchasePrice, material.profitMarkup) ?? "") : "" });
  }

  function changeDirect(row, changes) {
    setRows((current) => current.map((item) => item.key === row.key ? { ...item, ...changes } : item));
  }

  function changeMeasurement(row, field, value) {
    setRows((current) => current.map((item) => {
      if (item.key !== row.key) return item;
      const measurementValues = item.direct ? updateQuotationMeasurement(item.measurementValues, field, value) : { ...item.measurementValues, [field]: value };
      if (item.direct) return { ...item, measurementValues };
      const quantity = measurementQuantity(item.config, measurementValues);
      return { ...item, measurementValues, quantity: quantity == null ? "" : String(quantity) };
    }));
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting.current) return;
    if (!selectedLead || !preview || populatedRows.some((row) => !row.material || (!sectionGst && row.material.gstRate == null) || (row.direct ? calculateQuotationMeasurement(row).total == null : (row.config && measurementQuantity(row.config, row.measurementValues) == null)))) {
      setError("quotations.invalid");
      return;
    }
    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const items = populatedRows.map((row) => ({ ...(row.itemId ? { itemId: row.itemId } : { materialId: row.materialId }), quantity: Number(row.quantity), ...(row.direct ? { calculationMethod: row.calculationMethod, dimensionUnit: row.dimensionUnit, unitOfMeasurement: row.unitOfMeasurement, measurementValues: Object.fromEntries(Object.entries(row.measurementValues || {}).filter(([, value]) => value !== "").map(([key, value]) => [key, Number(value)])) } : row.config ? { measurementValues: Object.fromEntries(Object.entries(row.measurementValues || {}).filter(([, value]) => value !== "").map(([key, value]) => [key, Number(value)])) } : {}) }));
      const values = { items, discountAmount: Number(discount || 0), additionalCharges: Number(charges || 0), salespersonRemarks: remarks };
      if (quotation) await updateQuotation(quotation._id, { ...values, expectedVersion: quotation.__v ?? 0 });
      else await createQuotation({ ...values, leadId });
      onCreated();
    } catch (requestError) {
      setError(requestError.message || "quotations.loadError");
      submitting.current = false;
      setSaving(false);
    }
  }

  return <form ref={formRef} onSubmit={submit} onInvalid={(event) => localizeMaterialValidity(event.target, t)} onInput={(event) => event.target.setCustomValidity?.("")} className="space-y-4 rounded-xl border border-[#E4E0D8] bg-[#FFFEFA] p-5">
    <h2 className="text-lg font-semibold text-[#252525]">{t(quotation ? "quotations.edit" : "quotations.create")}</h2>
    {loading ? <p role="status">{t("common.loading")}</p> : loadError ? <div role="alert" className="text-sm text-red-700">{loadError.startsWith("quotations.") ? t(loadError) : quotationMessage(t, loadError)} <button type="button" className={buttonClass} onClick={() => { setLoading(true); setLoadError(""); setRetry((current) => current + 1); }}>{t("quotations.retry")}</button></div> : <>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error.startsWith("quotations.") ? t(error) : quotationMessage(t, error)}</p>}
      <fieldset disabled={saving} className="space-y-4">
        {!quotation && <label className="block text-sm font-medium">{t("quotations.selectLead")}<select required className={`${inputClass} mt-1`} value={leadId} onChange={(event) => setLeadId(event.target.value)}><option value="">{t("quotations.choose")}</option>{leads.map((lead) => <option key={lead._id} value={lead._id}>{lead.leadNumber} — {lead.customerName}</option>)}</select></label>}
        {!quotation && !leads.length && <p className="text-sm text-[#858078]">{t("quotations.noLeads")}</p>}
        {selectedLead && <dl className="grid gap-3 rounded-lg bg-[#F3F0E7] p-4 text-sm sm:grid-cols-2">{[["lead", selectedLead.leadNumber], ["customer", selectedLead.customerName], ["project", selectedLead.projectType], ["requirement", selectedLead.requirementDescription], ["area", selectedLead.requirements?.areaSqFt]].map(([label, value]) => <div key={label}><dt className="text-[#858078]">{t(`quotations.${label}`)}</dt><dd className="break-words">{value ?? "-"}</dd></div>)}</dl>}
        <h3 className="font-semibold">{t("quotations.items")}</h3>
        {!activeMaterials.length && <p className="text-sm text-[#858078]">{t("quotations.noMaterials")}</p>}
        {populatedRows.map((row, index) => <div key={row.key} className="grid gap-3 rounded-lg border border-[#E4E0D8] p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-xs text-[#858078]">{t("quotations.category")}<select className={`${inputClass} mt-1`} value={row.category} onChange={(event) => selectCategory(row, event.target.value)}><option value="">{t("quotations.choose")}</option>{row.itemId && row.category && !categories.includes(row.category) && <option value={row.category}>{row.category}</option>}{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
          <label className="text-xs text-[#858078]">{t("materials.subcategory")}<select required={!row.itemId} disabled={!row.category} className={`${inputClass} mt-1`} value={row.subcategory} onChange={(event) => selectSubcategory(row, event.target.value) }><option value="">{t("quotations.choose")}</option>{row.itemId && row.subcategory && !subcategoriesFromMaterials(materials, row.category).includes(row.subcategory) && <option value={row.subcategory}>{row.subcategory}</option>}{subcategoriesFromMaterials(materials, row.category).map((subcategory) => <option key={subcategory} value={subcategory}>{subcategory}</option>)}</select></label>
          <label className="text-xs text-[#858078]">{t("quotations.material")}<select required disabled={!row.subcategory || row.configState === "loading"} className={`${inputClass} mt-1`} value={row.materialId} onChange={(event) => selectMaterial(row, event.target.value)}><option value="">{row.subcategory && !activeMaterialsForSelection(materials, row.category, row.subcategory).length ? t("quotations.noMaterials") : t("quotations.choose")}</option>{row.snapshot && <option value={row.materialId}>{row.snapshot.materialName}</option>}{activeMaterialsForSelection(materials, row.category, row.subcategory).filter((material) => !row.snapshot || material._id !== row.materialId).map((material) => <option key={material._id} value={material._id}>{material.materialName}</option>)}</select></label>
          {row.direct ? <>
            <label className="text-xs text-[#858078]">{t("materialUi.calculationMethod")}<select required className={`${inputClass} mt-1`} value={row.calculationMethod} onChange={(event) => changeDirect(row, { calculationMethod: event.target.value, measurementValues: {} })}><option value="">{t("quotations.choose")}</option><option value="AREA">{t("materialUi.areaBased")}</option><option value="VOLUME">{t("materialUi.volumeBased")}</option><option value="FIXED">{t("materialUi.fixedBased")}</option></select></label>
            {row.materialId && <p className="text-sm">{t("materialUi.billingUnit")}: {quotationUnit(t, row.unitOfMeasurement, (billingUnits[row.calculationMethod] || []).find((unit) => unit.value === row.unitOfMeasurement)?.label || row.unitOfMeasurement || t("quotationUi.notSet"))}{row.calculationMethod !== "FIXED" && <> · {t("materialUi.dimensionUnit")}: {row.dimensionUnit ? t(`materialUi.dimensionUnits.${row.dimensionUnit}`, { defaultValue: row.dimensionUnit }) : t("quotationUi.notSet")}</>}</p>}
            {row.materialId && row.calculationMethod && (!(billingUnits[row.calculationMethod] || []).some((unit) => unit.value === row.unitOfMeasurement) || (row.calculationMethod !== "FIXED" && !["MM", "CM", "Inches", "Feet"].includes(row.dimensionUnit))) && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{t("quotationUi.incompatibleUnits")}</p>}
            {(row.calculationMethod === "FIXED" ? ["quantity"] : row.calculationMethod === "AREA" ? ["length", "width"] : row.calculationMethod === "VOLUME" ? ["length", "width", "height"] : []).map((field) => <label key={field} className="text-xs text-[#858078]">{t(`quotationUi.measurements.${field}`)}<input required type="number" min="0.000001" step="any" className={`${inputClass} mt-1`} value={row.measurementValues?.[field] ?? ""} onChange={(event) => changeMeasurement(row, field, event.target.value)} /></label>)}
            {row.itemId && Number(row.measurementValues?.requiredQuantity) !== 1 && Number(row.measurementValues?.requiredQuantity) > 0 && <p className="text-sm text-[#858078] sm:col-span-2">{t("quotationUi.legacyQuantity", { quantity: row.measurementValues.requiredQuantity })}</p>}
            {row.calculationMethod && <label className="text-xs text-[#858078]">{t(row.calculationMethod === "AREA" ? "quotationUi.totalArea" : row.calculationMethod === "VOLUME" ? "quotationUi.totalVolume" : "quotationUi.totalQuantity")}<input readOnly className={`${inputClass} mt-1`} value={row.quantity === "" ? "" : `${Number(Number(row.quantity).toPrecision(10))} ${quotationUnit(t, row.unitOfMeasurement, (billingUnits[row.calculationMethod] || []).find((unit) => unit.value === row.unitOfMeasurement)?.label || "")}`} /></label>}
          </> : <>
          {row.config?.isActive && Array.isArray(row.config.fields) && row.config.fields.map((field) => <label key={field.fieldKey} className="text-xs text-[#858078]">{field.label}{field.unit ? ` (${field.unit})` : ""}{(field.required || measurementOperands(row.config)?.includes(field.fieldKey)) && " *"}<input type="number" step="any" min={field.min ?? undefined} max={field.max ?? undefined} required={field.required || measurementOperands(row.config)?.includes(field.fieldKey)} className={`${inputClass} mt-1`} value={row.measurementValues?.[field.fieldKey] ?? ""} onChange={(event) => changeMeasurement(row, field.fieldKey, event.target.value)} /></label>)}
          {row.config?.isActive && row.config.formula && <p className="text-xs text-[#858078] sm:col-span-2">{t("quotations.measurementFormula")}: {row.config.formula} → {quotationUnit(t, row.config.resultUnit)}</p>}
          {supportedConfiguration(row.config) && row.config.measurementType !== "QUANTITY" && <label className="text-xs text-[#858078]">{t("quotations.quantity")}{row.config.resultUnit ? ` (${row.config.resultUnit})` : ""}<input type="text" readOnly className={`${inputClass} mt-1`} value={row.quantity} /></label>}
          {row.itemId && !row.config && <p className="text-sm">{t("quotations.quantity")}: {row.quantity}</p>}
          {row.itemId && !supportedConfiguration(row.config) && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{t("quotations.measurementUnavailable")}</p>}
          {row.configState === "loading" && <p role="status" className="text-sm sm:col-span-2">{t("quotations.measurementLoading")}</p>}
          {row.configState === "incompatible" && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{t("quotations.measurementUnitMismatch")}</p>}
          {row.configNotice === "override" && <p role="status" className="text-sm text-[#555149] sm:col-span-2">{t("quotations.measurementUnitOverride")}</p>}
          {["invalid", "error"].includes(row.configState) && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{t(row.configState === "error" ? "quotations.measurementLoadError" : "quotations.measurementUnavailable")}</p>}
          </>}
          <label className="text-xs text-[#858078]">{t("quotations.rate")}<input type="text" readOnly className={`${inputClass} mt-1`} value={row.estimatedRate === "" ? "" : currency.format(Number(row.estimatedRate))} /></label>
          <p className="text-sm">{t("quotations.unit")}: {quotationUnit(t, (row.direct ? row.unitOfMeasurement : row.material?.unitOfMeasurement) || "-")}</p><p className="text-sm">{t("quotations.amount")}: {rowAmounts[index] == null ? "-" : currency.format(rowAmounts[index])}</p>{quotation && <p className="text-sm">{t("quotations.gstRate")}: {row.material?.gstRate == null ? "-" : `${row.material.gstRate}%`}</p>}<p className="text-sm">{t("quotations.gstAmount")}: {preview ? currency.format(preview.rows[index].gst) : "-"}</p>
          {!sectionGst && row.material && row.material.gstRate == null && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{t("quotations.missingGst")}</p>}
          {row.material?.specifications && Object.keys(row.material.specifications).length > 0 && <p className="break-words text-xs text-[#858078] sm:col-span-2 lg:col-span-3">{Object.entries(row.material.specifications).map(([key, value]) => `${key}: ${typeof value === "object" ? JSON.stringify(value) : value}`).join(" · ")}</p>}
          <button type="button" className={buttonClass} onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}>{t("quotations.remove")}</button>
        </div>)}
        <button type="button" className={buttonClass.replace("hover:bg-[#E9E1D1]", "")} onClick={() => setRows((current) => [...current, blankRow()])}>{t("quotations.addRow")}</button>
        <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">{t("quotations.discount")}<input type="number" min="0" step="any" className={`${inputClass} mt-1`} value={discount} onChange={(event) => setDiscount(event.target.value)} /></label><label className="text-sm">{t("quotations.charges")}<input type="number" min="0" step="any" className={`${inputClass} mt-1`} value={charges} onChange={(event) => setCharges(event.target.value)} /></label></div>
        <label className="block text-sm">{t("quotations.remarks")}<textarea className={`${inputClass} mt-1`} rows={3} value={remarks} onChange={(event) => setRemarks(event.target.value)} /></label>
        <div className="rounded-lg bg-[#F3F0E7] p-4 text-sm"><p className="mb-2 text-[#858078]">{t("quotations.previewNote")}</p>{preview ? <>{sectionGst ? <>{["A", "B"].filter((section) => populatedRows.some((row) => row.materialId && (section === "A" ? ["AREA", "VOLUME"].includes(row.calculationMethod) : row.calculationMethod === "FIXED"))).map((section) => <div key={section} className="mb-3">{[["quotationUi.subtotalAfterDiscount", preview.sections[section].subtotal], ["quotationUi.cgst", preview.sections[section].cgst], ["quotationUi.sgst", preview.sections[section].sgst], ["quotationUi.totalWithGst", preview.sections[section].total]].map(([label, value]) => <p key={label} className="flex justify-between gap-4 py-1"><span>{t(label)}</span><strong>{currency.format(value)}</strong></p>)}</div>)}{[["discount", preview.discount], ["charges", preview.charges], ["total", preview.total]].map(([label, value]) => <p key={label} className="flex justify-between gap-4 py-1"><span>{t(`quotations.${label}`)}</span><strong>{currency.format(value)}</strong></p>)}</> : [["subtotal", preview.subtotal], ["discount", preview.discount], ["totalGst", preview.totalGst], ["charges", preview.charges], ["total", preview.total]].map(([label, value]) => <p key={label} className="flex justify-between gap-4 py-1"><span>{t(`quotations.${label}`)}</span><strong>{currency.format(value)}</strong></p>)}</> : <p>{t("quotations.previewUnavailable")}</p>}</div>
      </fieldset>
    </>}
    <div className="flex justify-end gap-2"><button type="button" className={buttonClass} disabled={saving} onClick={onCancel}>{t("common.cancel")}</button><button type="submit" className={`${buttonClass} bg-[#24231F] text-white`} disabled={loading || Boolean(loadError) || saving}>{saving ? t("common.saving") : t("quotations.save")}</button></div>
  </form>;
}
