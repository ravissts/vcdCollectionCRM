import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { createMaterial, updateMaterial } from "../../services/materialService";
import { getAllCategories, getSubcategories } from "../../services/materialCategoryService";
import { calculateMaterialRate } from "../quotations/calculations";
import { billingUnits, calculateDirectMeasurement } from "./measurementCalculation";
import { categoryLabel } from "./categoryLabel";
import { localizeMaterialValidity, materialMessage } from "./materialUi";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const inputClass = "mt-1 w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#B99550]";
const labelClass = "block text-sm font-medium text-[#555149]";
const billingUnitKeys = { "Sq.ft": "squareFoot", "Sq.m": "squareMeter", Cft: "cubicFoot", "Cu.m": "cubicMeter", Pcs: "pieces", Set: "set", Kg: "kilogram", Ltr: "litre", Box: "box", Roll: "roll", Sheet: "sheet", Point: "point", Job: "job" };
const initialValues = {
  materialName: "", materialCategory: "", materialSubcategory: "", brandName: "",
  calculationMethod: "", length: "", width: "", height: "", quantity: "", dimensionUnit: "",
  unitOfMeasurement: "", purchasePrice: "", profitMarkup: "0", gstRate: "",
};

export default function MaterialForm({ material, onCancel, onCreated, embedded = false }) {
  const { t, i18n } = useTranslation();
  const dialogRef = useRef(null);
  const formRef = useRef(null);
  const submitting = useRef(false);
  const [values, setValues] = useState(() => Object.fromEntries(
    Object.entries(initialValues).map(([field, fallback]) => {
      const value = field === "quantity" ? material?.measurementValues?.quantity : material?.[field];
      return [field, value == null ? fallback : String(value)];
    })
  ));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [subcategoryOptions, setSubcategoryOptions] = useState([]);
  const [categoryError, setCategoryError] = useState("");
  const [subcategoryError, setSubcategoryError] = useState("");
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [subcategoriesLoading, setSubcategoriesLoading] = useState(false);
  const [optionsReload, setOptionsReload] = useState(0);
  const unitOptions = billingUnits[values.calculationMethod] || [];
  const calculatedMeasurement = calculateDirectMeasurement(values);
  const selectedCategory = categoryOptions.find((item) => item.categoryName === values.materialCategory);
  const selectedCategoryId = selectedCategory?._id;
  const sellingPrice = calculateMaterialRate(values.purchasePrice, values.profitMarkup === "" ? 0 : values.profitMarkup);
  const sellingPriceWithGst = sellingPrice === null || values.gstRate === "" ? null : calculateMaterialRate(sellingPrice, values.gstRate);

  useEffect(() => {
    for (const field of Array.from(formRef.current?.elements || [])) {
      if (field.validity?.customError) localizeMaterialValidity(field, t);
    }
  }, [t]);

  useEffect(() => {
    let current = true;
    setCategoriesLoading(true);
    setCategoryError("");
    getAllCategories({ status: "Active" }).then(({ data }) => {
      if (current) setCategoryOptions(Array.isArray(data) ? data : []);
    }).catch((err) => { if (current) { setCategoryOptions([]); setCategoryError(err.message || "Unable to load categories."); } })
      .finally(() => { if (current) setCategoriesLoading(false); });
    return () => { current = false; };
  }, [optionsReload]);

  useEffect(() => {
    let current = true;
    setSubcategoryOptions([]);
    setSubcategoryError("");
    if (!selectedCategoryId) { setSubcategoriesLoading(false); return () => { current = false; }; }
    setSubcategoriesLoading(true);
    getSubcategories(selectedCategoryId, { status: "Active" }).then(({ data }) => {
      if (current) setSubcategoryOptions(Array.isArray(data) ? data : []);
    }).catch((err) => { if (current) setSubcategoryError(err.message || "Unable to load subcategories."); })
      .finally(() => { if (current) setSubcategoriesLoading(false); });
    return () => { current = false; };
  }, [selectedCategoryId, optionsReload]);

  useEffect(() => {
    if (embedded) return undefined;
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, [embedded]);

  function change(field, value) {
    setValues((current) => ({ ...current, [field]: value,
      ...(field === "materialCategory" ? { materialSubcategory: "" } : {}),
      ...(field === "calculationMethod" ? { length: "", width: "", height: "", quantity: "", dimensionUnit: "", unitOfMeasurement: "" } : {}),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting.current) return;
    const pricesValid = values.purchasePrice.trim() !== "" && [values.purchasePrice, values.profitMarkup].every((value) => Number.isFinite(Number(value)) && Number(value) >= 0);
    if (!values.materialName.trim() || !values.materialCategory || !values.materialSubcategory || calculatedMeasurement === null || !pricesValid) {
      setError("materials.requiredFields");
      return;
    }
    const payload = {
      materialName: values.materialName.trim(), materialCategory: values.materialCategory,
      materialSubcategory: values.materialSubcategory, brandName: values.brandName.trim(),
      calculationMethod: values.calculationMethod,
      ...(values.calculationMethod !== "FIXED" ? { length: Number(values.length), width: Number(values.width), dimensionUnit: values.dimensionUnit } : {}),
      ...(values.calculationMethod === "VOLUME" ? { height: Number(values.height) } : {}),
      ...(values.calculationMethod === "FIXED" ? { quantity: Number(values.quantity) } : {}),
      unitOfMeasurement: values.unitOfMeasurement, purchasePrice: Number(values.purchasePrice),
      profitMarkup: Number(values.profitMarkup),
      ...(values.gstRate !== "" ? { gstRate: Number(values.gstRate) } : material ? { gstRate: null } : {}),
    };

    submitting.current = true;
    setSaving(true);
    setError("");
    try {
      const result = material ? await updateMaterial(material._id, payload) : await createMaterial(payload);
      onCreated(result.data);
    } catch (requestError) {
      setError(requestError.message || (material ? "materials.updateError" : "materials.saveError"));
      submitting.current = false;
      setSaving(false);
    }
  }

  function renderInput(field, label, options = {}) {
    return <label className={labelClass}>{label}{options.required && " *"}<input className={inputClass} value={values[field]} onChange={(event) => change(field, event.target.value)} {...options} /></label>;
  }

  const form = (
      <form ref={formRef} onSubmit={handleSubmit} onInvalid={(event) => localizeMaterialValidity(event.target, t)} onInput={(event) => event.target.setCustomValidity?.("")}>
        <div className="flex items-center justify-between border-b border-[#E4E0D8] px-5 py-4"><h2 id="material-form-title" className="text-lg font-semibold">{t(material ? "materials.editTitle" : "materials.add")}</h2><button type="button" aria-label={t("materials.close")} onClick={onCancel} disabled={saving} className="rounded px-2 py-1 text-xl disabled:opacity-50">×</button></div>
        <fieldset disabled={saving} className="space-y-6 p-5">
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error.startsWith("materials.") ? t(error) : materialMessage(t, error)}</p>}
          {(categoryError || subcategoryError) && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{materialMessage(t, categoryError || subcategoryError)} <button type="button" className="underline" onClick={() => setOptionsReload((value) => value + 1)}>{t("materials.retry")}</button></div>}
          <section className="space-y-3"><h3 className="font-semibold">{t("materials.basicInformation")}</h3><div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>{t("materials.category")} *<select className={inputClass} required value={values.materialCategory} onChange={(event) => change("materialCategory", event.target.value)}><option value="">{t("materials.selectOption")}</option>{material && values.materialCategory && !selectedCategory && <option value={values.materialCategory}>{values.materialCategory}</option>}{categoryOptions.map((category) => <option key={category._id} value={category.categoryName}>{categoryLabel(category, i18n.resolvedLanguage)}</option>)}</select>{categoriesLoading ? <span role="status">{t("materialUi.loadingCategories")}</span> : !categoryError && !categoryOptions.length ? <span>{t("materialUi.noCategories")}</span> : null}</label>
            <label className={labelClass}>{t("materials.subcategory")} *<select required className={inputClass} disabled={!values.materialCategory} value={values.materialSubcategory} onChange={(event) => change("materialSubcategory", event.target.value)}><option value="">{t("materials.selectOption")}</option>{material && values.materialSubcategory && !subcategoryOptions.some((item) => item.subcategoryName === values.materialSubcategory) && <option value={values.materialSubcategory}>{values.materialSubcategory}</option>}{subcategoryOptions.map((subcategory) => <option key={subcategory._id} value={subcategory.subcategoryName}>{subcategory.subcategoryName}</option>)}</select>{subcategoriesLoading ? <span role="status">{t("materialUi.loadingSubcategories")}</span> : selectedCategoryId && !subcategoryError && !subcategoryOptions.length ? <span>{t("materialUi.noSubcategories")}</span> : null}</label>
            {renderInput("materialName", t("materials.name"), { required: true, autoFocus: true })}
            {renderInput("brandName", t("materials.brand"))}
          </div></section>
          <section className="space-y-3"><h3 className="font-semibold">{t("materialUi.measurementConfiguration")}</h3><div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>{t("materialUi.calculationMethod")} *<select className={inputClass} required disabled={!values.materialSubcategory} value={values.calculationMethod} onChange={(event) => change("calculationMethod", event.target.value)}><option value="">{t("materials.selectOption")}</option><option value="AREA">{t("materialUi.areaBased")}</option><option value="VOLUME">{t("materialUi.volumeBased")}</option><option value="FIXED">{t("materialUi.fixedBased")}</option></select></label>
            {values.calculationMethod && values.calculationMethod !== "FIXED" && <>
              {renderInput("length", t("materials.length"), { type: "number", min: "0.000001", step: "any", required: true })}
              {renderInput("width", t("materials.width"), { type: "number", min: "0.000001", step: "any", required: true })}
              {values.calculationMethod === "VOLUME" && renderInput("height", t("materialUi.height"), { type: "number", min: "0.000001", step: "any", required: true })}
              <label className={labelClass}>{t("materialUi.dimensionUnit")} *<select className={inputClass} required value={values.dimensionUnit} onChange={(event) => change("dimensionUnit", event.target.value)}><option value="">{t("materials.selectOption")}</option>{["MM", "CM", "Inches", "Feet"].map((unit) => <option key={unit} value={unit}>{t(`materialUi.dimensionUnits.${unit}`)}</option>)}</select></label>
            </>}
            {values.calculationMethod === "FIXED" && renderInput("quantity", t("materialUi.quantity"), { type: "number", min: "0.000001", step: "any", required: true })}
            <label className={labelClass}>{t("materialUi.billingUnit")} *<select className={inputClass} required value={unitOptions.some((unit) => unit.value === values.unitOfMeasurement) ? values.unitOfMeasurement : ""} onChange={(event) => change("unitOfMeasurement", event.target.value)}><option value="">{t("materials.selectOption")}</option>{unitOptions.map((unit) => <option key={unit.value} value={unit.value}>{t(`materialUi.billingUnits.${billingUnitKeys[unit.value]}`, { defaultValue: unit.label })}</option>)}</select></label>
            {values.calculationMethod && <label className={labelClass}>{t(values.calculationMethod === "AREA" ? "materialUi.calculatedArea" : values.calculationMethod === "VOLUME" ? "materialUi.calculatedVolume" : "materialUi.calculatedQuantity")}<input className={inputClass} readOnly value={calculatedMeasurement === null ? "" : `${Number(calculatedMeasurement.toPrecision(10))} ${t(`materialUi.billingUnits.${billingUnitKeys[values.unitOfMeasurement]}`, { defaultValue: unitOptions.find((unit) => unit.value === values.unitOfMeasurement)?.label || "" })}`} /></label>}
          </div></section>
          <section className="space-y-3"><h3 className="font-semibold">{t("materials.pricing")}</h3><div className="grid gap-4 sm:grid-cols-2">
            {renderInput("purchasePrice", t("materials.purchasePrice"), { type: "number", min: "0", step: "any", required: true })}{renderInput("profitMarkup", t("materials.profitMarkup", { defaultValue: "Profit Markup (%)" }), { type: "number", min: "0", step: "any" })}
            <label className={labelClass}>{t("materials.calculatedSellingPrice")}<input className={inputClass} readOnly value={sellingPrice === null ? "" : currency.format(sellingPrice)} /></label>
            <label className={labelClass}>{t("materials.gstRate")}<select className={inputClass} value={values.gstRate} onChange={(event) => change("gstRate", event.target.value)}><option value="">{t("materials.selectOption")}</option>{values.gstRate !== "" && !["0", "5", "12", "18", "28"].includes(values.gstRate) && <option value={values.gstRate} disabled>{values.gstRate}%</option>}{[0, 5, 12, 18, 28].map((rate) => <option key={rate} value={rate}>{rate}%</option>)}</select></label>
            <label className={labelClass}>{t("materials.sellingPriceWithGst")}<input className={inputClass} readOnly value={sellingPriceWithGst === null ? "" : currency.format(sellingPriceWithGst)} /></label>
          </div></section>
        </fieldset>
        <div className="flex justify-end gap-3 border-t border-[#E4E0D8] bg-[#F3F0E7] px-5 py-4"><button type="button" disabled={saving} onClick={onCancel} className="rounded-lg border border-[#E4E0D8] bg-white px-4 py-2 text-sm disabled:opacity-50">{t("common.cancel")}</button><button type="submit" disabled={saving} className="rounded-lg bg-[#24231F] px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving ? t("common.saving") : t(material ? "materials.update" : "materials.save")}</button></div>
      </form>
  );
  if (embedded) return form;
  return <dialog ref={dialogRef} aria-labelledby="material-form-title" onCancel={(event) => { event.preventDefault(); if (!saving) onCancel(); }} className="m-auto max-h-[90vh] w-[min(95vw,760px)] overflow-y-auto rounded-xl border border-[#E4E0D8] bg-[#FFFEFA] p-0 text-[#252525] shadow-xl backdrop:bg-black/50">{form}</dialog>;
}
