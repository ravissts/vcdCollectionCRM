import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getMaterialById } from "../../services/materialService";
import { getMeasurementConfigurationById } from "../../services/materialCategoryService";
import MaterialForm from "./MaterialForm";
import { materialMessage, materialUnitLabel } from "./materialUi";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

function display(value) {
  if (value == null || (typeof value === "string" && !value.trim())) return "-";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

function price(value) {
  return value == null || value === "" || !Number.isFinite(Number(value)) ? "-" : currency.format(Number(value));
}

function date(value, locale) {
  if (!value) return "-";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "-" : parsed.toLocaleString(locale);
}

function DetailsSection({ title, entries }) {
  return <section className="space-y-3"><h3 className="font-semibold text-[#252525]">{title}</h3><dl className="grid gap-4 text-sm sm:grid-cols-2">{entries.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[#858078] [overflow-wrap:anywhere]">{label}</dt><dd className="mt-1 whitespace-pre-wrap text-[#252525] [overflow-wrap:anywhere]">{display(value)}</dd></div>)}</dl></section>;
}

export default function MaterialDetailsModal({ materialId, onClose, categories, initialEdit = false, onUpdated }) {
  const { t, i18n } = useTranslation();
  const dialogRef = useRef(null);
  const [material, setMaterial] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(initialEdit);
  const [measurementConfig, setMeasurementConfig] = useState(null);
  const [measurementConfigError, setMeasurementConfigError] = useState(false);
  const configurationId = material?.measurementConfiguration?._id || material?.measurementConfiguration;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    let current = true;
    getMaterialById(materialId)
      .then(({ data }) => { if (current) setMaterial(data || null); })
      .catch((requestError) => { if (current) setError(requestError.message || "Unable to load material details."); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [materialId]);

  useEffect(() => {
    let current = true;
    setMeasurementConfig(null);
    setMeasurementConfigError(false);
    if (configurationId) getMeasurementConfigurationById(configurationId)
      .then(({ data }) => { if (current) setMeasurementConfig(data); })
      .catch(() => { if (current) setMeasurementConfigError(true); });
    return () => { current = false; };
  }, [configurationId]);

  const status = material?.materialStatus === "Active" ? t("materials.active") : material?.materialStatus === "Inactive" ? t("materials.inactive") : material?.materialStatus;
  const creator = typeof material?.createdBy === "object" && material.createdBy !== null
    ? material.createdBy.name || (material.createdBy._id ? t("materials.userId", { id: material.createdBy._id }) : "-")
    : material?.createdBy ? t("materials.userId", { id: material.createdBy }) : "-";
  const measurementValues = material?.measurementValues && typeof material.measurementValues === "object" ? Object.entries(material.measurementValues) : [];
  const dimensionEntries = measurementValues.length ? [
    ...measurementValues.map(([key, value]) => {
      const field = measurementConfig?.fields?.find((item) => item.fieldKey === key);
      return [field ? `${field.label}${field.unit ? ` (${field.unit})` : ""}` : key, value];
    }),
    ...(material.calculatedMeasurement != null ? [[t("materialUi.calculatedMeasurement"), `${material.calculatedMeasurement}${material.measurementResultUnit ? ` ${materialUnitLabel(t, material.measurementResultUnit)}` : ""}`]] : []),
    [t("materials.unit"), materialUnitLabel(t, material.unitOfMeasurement)],
  ] : [[t("materials.thickness"), material?.thickness], [t("materials.length"), material?.length], [t("materials.width"), material?.width], ...(material?.calculatedMeasurement != null ? [[t("materialUi.calculatedMeasurement"), `${material.calculatedMeasurement}${material.measurementResultUnit ? ` ${materialUnitLabel(t, material.measurementResultUnit)}` : ""}`]] : []), [t("materials.unit"), materialUnitLabel(t, material?.unitOfMeasurement)]];

  return (
    <dialog ref={dialogRef} aria-labelledby="material-details-title" onCancel={(event) => { event.preventDefault(); if (!editing || !material) onClose(); }} className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-[760px] overflow-y-auto border-l border-[#E4E0D8] bg-[#FFFEFA] p-0 text-[#252525] shadow-xl backdrop:bg-black/50">
      <div className="flex items-start justify-between gap-4 border-b border-[#E4E0D8] px-5 py-4"><div className="min-w-0"><h2 id="material-details-title" className="text-lg font-semibold [overflow-wrap:anywhere]">{material?.materialName || t("materials.detailsTitle")}</h2><p className="mt-1 text-sm text-[#858078] [overflow-wrap:anywhere]">{display(material?.materialId)} · {display(status)}</p></div>{(!editing || !material) && <button type="button" aria-label={t("materials.close")} onClick={onClose} className="rounded px-2 py-1 text-xl">×</button>}</div>
      {editing && material && !loading && !error ? <MaterialForm embedded categories={categories} material={material} onCancel={() => setEditing(false)} onCreated={(updated) => { setMaterial(updated); setEditing(false); onUpdated(); }} /> : <>
      <div className="space-y-6 p-5">
        {loading ? <p role="status" className="text-sm text-[#858078]">{t("materials.detailsLoading")}</p> : error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{t("materials.detailsError")} {materialMessage(t, error)}</p> : !material ? <p className="text-sm text-[#858078]">{t("materials.detailsEmpty")}</p> : <>
          <DetailsSection title={t("materials.basicInformation")} entries={[[t("materials.id"), material.materialId], [t("materials.name"), material.materialName], [t("materials.category"), material.materialCategory], [t("materials.subcategory"), material.materialSubcategory], [t("materials.brand"), material.brandName], [t("materials.manufacturer"), material.manufacturer]]} />
          <DetailsSection title={t("materials.dimensions")} entries={dimensionEntries} />
          {measurementConfigError && <p role="status" className="text-sm text-[#858078]">{t("materialUi.measurementLabelsUnavailable")}</p>}
          <DetailsSection title={t("materials.pricing")} entries={[[t("materials.purchasePrice"), price(material.purchasePrice)], [t("materials.sellingPrice"), price(material.sellingPrice)], [t("materials.gstRate"), material.gstRate == null || material.gstRate === "" ? "-" : `${material.gstRate}%`]]} />
          <DetailsSection title={t("materials.otherInformation")} entries={[[t("materials.status"), status], [t("materials.createdBy"), creator], [t("materials.createdAt"), date(material.createdAt, i18n.language)], [t("materials.updatedAt"), date(material.updatedAt, i18n.language)]]} />
        </>}
      </div>
      <div className="flex justify-end border-t border-[#E4E0D8] bg-[#F3F0E7] px-5 py-4"><button type="button" onClick={onClose} className="rounded-lg border border-[#E4E0D8] bg-white px-4 py-2 text-sm text-[#252525]">{t("materials.close")}</button></div>
      </>}
    </dialog>
  );
}
