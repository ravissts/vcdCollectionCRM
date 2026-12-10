import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { createMaterial, updateMaterial } from "../../services/materialService";

const units = ["Sq.ft", "Sq.m", "Rft", "Nos", "Set", "Pcs", "Kg", "Gm", "Ltr", "Box", "Roll", "Sheet", "Bundle", "Pair", "Cft"];
const specificationFields = {
  Plywood: ["Grade", "Size", "Waterproof Type"],
  MDF: ["Density", "Size"],
  HDHMR: ["Grade", "Size"],
  Laminate: ["Finish", "Texture", "Size"],
  "Acrylic Sheet": ["Colour", "Finish"],
  Veneer: ["Wood Type", "Finish"],
  Hinges: ["Type", "Size", "Opening Angle"],
  "Drawer Channels": ["Type", "Load Capacity"],
  Handles: ["Material", "Size", "Finish"],
  Marble: ["Colour", "Finish", "Slab Size"],
  Granite: ["Colour", "Finish"],
  Paint: ["Brand", "Finish", "Coverage"],
  "LED Lights": ["Wattage", "Colour Temperature", "Size"],
};
const glassFields = ["Type", "Colour"];
const flooringFields = ["Material Type", "Size", "Finish"];
const inputClass = "mt-1 w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#B99550]";
const labelClass = "block text-sm font-medium text-[#555149]";
const initialValues = {
  materialName: "", materialCategory: "", materialSubcategory: "", brandName: "", manufacturer: "",
  thickness: "", length: "", width: "", unitOfMeasurement: "", purchasePrice: "", sellingPrice: "",
  gstRate: "", materialStatus: "Active",
};

function getSpecificationFields(category, subcategory) {
  if (category === "Flooring Materials" && subcategory) return flooringFields;
  if (["Toughened Glass", "Clear Glass", "Frosted Glass", "Decorative Glass"].includes(subcategory)) return glassFields;
  return specificationFields[subcategory] || [];
}

export default function MaterialForm({ categories, material, onCancel, onCreated, embedded = false }) {
  const { t } = useTranslation();
  const dialogRef = useRef(null);
  const submitting = useRef(false);
  const [values, setValues] = useState(() => Object.fromEntries(
    Object.entries(initialValues).map(([field, fallback]) => [field, material?.[field] == null ? fallback : String(material[field])])
  ));
  const [specifications, setSpecifications] = useState(() => ({ ...(material?.specifications || {}) }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fields = getSpecificationFields(values.materialCategory, values.materialSubcategory);

  useEffect(() => {
    if (embedded) return undefined;
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, [embedded]);

  function change(field, value) {
    setValues((current) => ({
      ...current,
      [field]: value,
      ...(field === "materialCategory" ? { materialSubcategory: "" } : {}),
    }));
    if (field === "materialCategory" || field === "materialSubcategory") {
      setSpecifications((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !fields.includes(key))));
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const pricesValid = [values.purchasePrice, values.sellingPrice].every((value) => value.trim() !== "" && Number.isFinite(Number(value)) && Number(value) >= 0);
    const dimensionsValid = [values.length, values.width].every((value) => value === "" || (Number.isFinite(Number(value)) && Number(value) > 0));
    if (!values.materialName.trim() || !values.materialCategory || !values.unitOfMeasurement || !pricesValid || !dimensionsValid) {
      setError(t("materials.requiredFields"));
      return;
    }

    const payload = {
      materialName: values.materialName.trim(),
      materialCategory: values.materialCategory,
      unitOfMeasurement: values.unitOfMeasurement,
      purchasePrice: Number(values.purchasePrice),
      sellingPrice: Number(values.sellingPrice),
      materialStatus: values.materialStatus,
      specifications: Object.fromEntries(Object.entries(specifications)
        .filter(([, value]) => typeof value !== "string" || value.trim())
        .map(([key, value]) => [key, typeof value === "string" ? value.trim() : value])),
    };
    for (const field of ["materialSubcategory", "brandName", "manufacturer", "thickness"]) {
      if (values[field].trim() || material) payload[field] = values[field].trim();
    }
    for (const field of ["length", "width", "gstRate"]) {
      if (values[field] !== "") payload[field] = Number(values[field]);
      else if (material) payload[field] = null;
    }

    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const result = material ? await updateMaterial(material._id, payload) : await createMaterial(payload);
      onCreated(result.data);
    } catch (requestError) {
      setError(requestError.message || t(material ? "materials.updateError" : "materials.saveError"));
      submitting.current = false;
      setSaving(false);
    }
  }

  function renderInput(field, label, options = {}) {
    return <label className={labelClass}>{label}{options.required && " *"}<input className={inputClass} value={values[field]} onChange={(event) => change(field, event.target.value)} {...options} /></label>;
  }

  const form = (
      <form onSubmit={handleSubmit}>
        <div className="flex items-center justify-between border-b border-[#E4E0D8] px-5 py-4"><h2 id="material-form-title" className="text-lg font-semibold">{t(material ? "materials.editTitle" : "materials.add")}</h2><button type="button" aria-label={t("materials.close")} onClick={onCancel} disabled={saving} className="rounded px-2 py-1 text-xl disabled:opacity-50">×</button></div>
        <fieldset disabled={saving} className="space-y-6 p-5">
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <section className="space-y-3"><h3 className="font-semibold">{t("materials.basicInformation")}</h3><div className="grid gap-4 sm:grid-cols-2">
            {renderInput("materialName", t("materials.name"), { required: true, autoFocus: true })}
            <label className={labelClass}>{t("materials.category")} *<select className={inputClass} required value={values.materialCategory} onChange={(event) => change("materialCategory", event.target.value)}><option value="">{t("materials.selectOption")}</option>{Object.keys(categories).map((category) => <option key={category}>{category}</option>)}</select></label>
            <label className={labelClass}>{t("materials.subcategory")}<select className={inputClass} disabled={!values.materialCategory} value={values.materialSubcategory} onChange={(event) => change("materialSubcategory", event.target.value)}><option value="">{t("materials.selectOption")}</option>{(categories[values.materialCategory] || []).map((subcategory) => <option key={subcategory}>{subcategory}</option>)}</select></label>
            {renderInput("brandName", t("materials.brand"))}{renderInput("manufacturer", t("materials.manufacturer"))}
          </div></section>
          <section className="space-y-3"><h3 className="font-semibold">{t("materials.dimensions")}</h3><div className="grid gap-4 sm:grid-cols-2">
            {renderInput("thickness", t("materials.thickness"))}{renderInput("length", t("materials.length"), { type: "number", min: "0", step: "any" })}{renderInput("width", t("materials.width"), { type: "number", min: "0", step: "any" })}
            <label className={labelClass}>{t("materials.unit")} *<select className={inputClass} required value={values.unitOfMeasurement} onChange={(event) => change("unitOfMeasurement", event.target.value)}><option value="">{t("materials.selectOption")}</option>{units.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
          </div></section>
          <section className="space-y-3"><h3 className="font-semibold">{t("materials.pricing")}</h3><div className="grid gap-4 sm:grid-cols-2">
            {renderInput("purchasePrice", t("materials.purchasePrice"), { type: "number", min: "0", step: "any", required: true })}{renderInput("sellingPrice", t("materials.sellingPrice"), { type: "number", min: "0", step: "any", required: true })}
            <label className={labelClass}>{t("materials.gstRate")}<select className={inputClass} value={values.gstRate} onChange={(event) => change("gstRate", event.target.value)}><option value="">{t("materials.selectOption")}</option>{values.gstRate !== "" && !["0", "5", "12", "18", "28"].includes(values.gstRate) && <option value={values.gstRate} disabled>{values.gstRate}%</option>}{[0, 5, 12, 18, 28].map((rate) => <option key={rate} value={rate}>{rate}%</option>)}</select></label>
            <label className={labelClass}>{t("materials.status")}<select className={inputClass} value={values.materialStatus} onChange={(event) => change("materialStatus", event.target.value)}><option value="Active">{t("materials.active")}</option><option value="Inactive">{t("materials.inactive")}</option></select></label>
          </div></section>
          <section className="space-y-3"><h3 className="font-semibold">{t("materials.specifications")}</h3>{fields.length ? <div className="grid gap-4 sm:grid-cols-2">{fields.map((field) => <label key={field} className={labelClass}>{field}<input className={inputClass} value={specifications[field] == null ? "" : String(specifications[field])} onChange={(event) => setSpecifications((current) => ({ ...current, [field]: event.target.value }))} /></label>)}</div> : <p className="text-sm text-[#858078]">{t("materials.noSpecifications")}</p>}</section>
        </fieldset>
        <div className="flex justify-end gap-3 border-t border-[#E4E0D8] bg-[#F3F0E7] px-5 py-4"><button type="button" disabled={saving} onClick={onCancel} className="rounded-lg border border-[#E4E0D8] bg-white px-4 py-2 text-sm disabled:opacity-50">{t("common.cancel")}</button><button type="submit" disabled={saving} className="rounded-lg bg-[#24231F] px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving ? t("common.saving") : t(material ? "materials.update" : "materials.save")}</button></div>
      </form>
  );
  if (embedded) return form;
  return <dialog ref={dialogRef} aria-labelledby="material-form-title" onCancel={(event) => { event.preventDefault(); if (!saving) onCancel(); }} className="m-auto max-h-[90vh] w-[min(95vw,760px)] overflow-y-auto rounded-xl border border-[#E4E0D8] bg-[#FFFEFA] p-0 text-[#252525] shadow-xl backdrop:bg-black/50">{form}</dialog>;
}
