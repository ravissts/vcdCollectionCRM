
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, Power, Tags, ArrowLeft, Trash2 } from "lucide-react";

import {
  getAllMaterials,
  updateMaterialStatus,
  deleteMaterial,
} from "../services/materialService";

import MaterialForm from "../components/materials/MaterialForm";
import MaterialDetailsModal from "../components/materials/MaterialDetailsModal";
import MaterialCategories from "./MaterialCategories";
import { materialMessage } from "../components/materials/materialUi";
import { categoryLabel } from "../components/materials/categoryLabel";
import { getAllCategories, getSubcategories } from "../services/materialCategoryService";
import { filterCategoryOptions, filterSubcategoryOptions } from "../components/materials/filterOptions";

const inputClass =
  "w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] focus:outline-none focus:ring-2 focus:ring-[#B99550]";

const buttonClass =
  "rounded-lg border border-[#E4E0D8] px-3 py-2 text-sm font-medium text-[#555149] hover:bg-[#E9E1D1] disabled:cursor-not-allowed disabled:opacity-50";

const initialFilters = {
  search: "",
  category: "",
  subcategory: "",
  brand: "",
  status: "",
  min: "",
  max: "",
};

export default function Materials({ user }) {
  const { t, i18n } = useTranslation();

  const [materials, setMaterials] = useState(null);
  const [filters, setFilters] = useState(initialFilters);
  const [categories, setCategories] = useState([]);
  const [subcategoryResult, setSubcategoryResult] = useState({ categoryId: null, data: [] });
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [subcategoriesLoading, setSubcategoriesLoading] = useState(false);
  const [categoryError, setCategoryError] = useState("");
  const [subcategoryError, setSubcategoryError] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState("");
  const [reload, setReload] = useState(0);

  const [showForm, setShowForm] = useState(false);
  const [selectedMaterial, setSelectedMaterial] = useState(null);
  const [drawer, setDrawer] = useState(null);

  // Admin-only Category Management view
  const [showCategories, setShowCategories] = useState(false);

  const isAdmin = user?.role === "Admin";

  useEffect(() => {
    const controller = new AbortController();

    getAllMaterials({}, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) {
          setMaterials(Array.isArray(data) ? data : []);
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setError(
            requestError.message || "Unable to load materials."
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    if (showCategories) return undefined;
    let current = true;
    setCategoriesLoading(true);
    setCategoryError("");
    getAllCategories().then(({ data }) => {
      if (current) setCategories(Array.isArray(data) ? data : []);
    }).catch((err) => { if (current) { setCategories([]); setCategoryError(err.message || "Unable to load categories."); } })
      .finally(() => { if (current) setCategoriesLoading(false); });
    return () => { current = false; };
  }, [showCategories, reload]);

  const selectedCategory = categories.find((item) => item.categoryName === filters.category);
  const selectedCategoryId = selectedCategory?._id;
  useEffect(() => {
    let current = true;
    setSubcategoryResult({ categoryId: null, data: [] });
    setSubcategoryError("");
    if (showCategories || !selectedCategoryId) { setSubcategoriesLoading(false); return () => { current = false; }; }
    setSubcategoriesLoading(true);
    getSubcategories(selectedCategoryId).then(({ data }) => {
      if (current) setSubcategoryResult({ categoryId: selectedCategoryId, data: Array.isArray(data) ? data : [] });
    }).catch((err) => { if (current) setSubcategoryError(err.message || "Unable to load subcategories."); })
      .finally(() => { if (current) setSubcategoriesLoading(false); });
    return () => { current = false; };
  }, [selectedCategoryId, showCategories, reload]);

  const categoryOptions = filterCategoryOptions(categories, materials || []);
  const subcategoryOptions = filterSubcategoryOptions(subcategoryResult.categoryId === selectedCategoryId ? subcategoryResult.data : [], materials || [], filters.category);

  const brands = [
    ...new Set(
      (materials || [])
        .map((material) => material.brandName?.trim())
        .filter(Boolean)
    ),
  ].sort();

  const search = filters.search.trim().toLowerCase();

  const filteredMaterials = (materials || []).filter((material) => {
    const sellingPrice = material.sellingPrice;

    const price =
      sellingPrice == null || sellingPrice === ""
        ? NaN
        : Number(sellingPrice);

    return (
      (!search ||
        [material.materialName, material.materialId].some((value) =>
          String(value || "").toLowerCase().includes(search)
        )) &&
      (!filters.category ||
        material.materialCategory === filters.category) &&
      (!filters.subcategory ||
        material.materialSubcategory === filters.subcategory) &&
      (!filters.brand ||
        material.brandName?.trim() === filters.brand) &&
      (!filters.status ||
        material.materialStatus === filters.status) &&
      (!filters.min ||
        (Number.isFinite(price) && price >= Number(filters.min))) &&
      (!filters.max ||
        (Number.isFinite(price) && price <= Number(filters.max)))
    );
  });

  function changeFilter(field, value) {
    setFilters((current) => ({
      ...current,
      [field]: value,
      ...(field === "category" ? { subcategory: "" } : {}),
    }));
  }

  function refresh() {
    setError("");
    setNotice("");
    setLoading(true);
    setReload((current) => current + 1);
  }

  async function changeStatus(material) {
    const nextStatus =
      material.materialStatus === "Active" ? "Inactive" : "Active";

    if (
      nextStatus === "Inactive" &&
      !window.confirm(
        t("materials.confirmDeactivate", {
          name: material.materialName,
        })
      )
    ) {
      return;
    }

    setPending(material._id);
    setError("");
    setNotice("");

    try {
      const { data } = await updateMaterialStatus(
        material._id,
        nextStatus
      );

      setMaterials((current) =>
        current.map((item) =>
          item._id === data._id ? data : item
        )
      );

      refresh();
      setNotice("materials.statusUpdated");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setPending("");
    }
  }

  async function removeMaterial(material) {
    if (pending || !window.confirm(t("materials.confirmDelete", { name: material.materialName }))) return;
    setPending(material._id);
    setError("");
    setNotice("");
    try {
      await deleteMaterial(material._id);
      refresh();
      setNotice("materials.deleted");
    } catch (requestError) {
      setError(requestError.message);
    } finally { setPending(""); }
  }

  // Admin-only Category Management screen
  if (showCategories && isAdmin) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setShowCategories(false)}
          className={buttonClass}
        >
          <ArrowLeft size={15} className="mr-1 inline" />
          {t("materialUi.backMaterials")}
        </button>

        <MaterialCategories user={user} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#252525]">
            {t("materials.title")}
          </h1>

          <p className="mt-1 text-sm text-[#858078]">
            {t("materials.description")}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonClass}
            onClick={refresh}
            disabled={loading || Boolean(pending)}
          >
            {t("materials.refresh")}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowCategories(true)}
              className={`${buttonClass} inline-flex items-center gap-2`}
            >
              <Tags size={15} />
              {t("materialUi.manageCategories")}
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setSelectedMaterial(null);
                setShowForm(true);
              }}
              className={`${buttonClass.replace("hover:bg-[#E9E1D1]", "")} bg-[#24231F] text-white`}
            >
              + {t("materials.add")}
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <section className="rounded-xl border border-[#E4E0D8] bg-[#FFFEFA] p-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="space-y-1 text-xs text-[#858078]">
            <span>{t("materials.search")}</span>
            <input
              className={inputClass}
              value={filters.search}
              onChange={(event) =>
                changeFilter("search", event.target.value)
              }
            />
          </label>

          <label className="space-y-1 text-xs text-[#858078]">
            <span>{t("materials.category")}</span>
            <select
              className={inputClass}
              value={filters.category}
              onChange={(event) =>
                changeFilter("category", event.target.value)
              }
            >
              <option value="">{t("materials.allCategories")}</option>
              {categoryOptions.map((category) => (
                <option key={category.categoryName} value={category.categoryName}>{categoryLabel(category, i18n.resolvedLanguage)}</option>
              ))}
            </select>
            {categoriesLoading ? <span role="status">{t("materialUi.loadingCategories")}</span> : !categoryError && !categoryOptions.length ? <span>{t("materialUi.noCategories")}</span> : null}
          </label>

          <label className="space-y-1 text-xs text-[#858078]">
            <span>{t("materials.subcategory")}</span>
            <select
              className={inputClass}
              value={filters.subcategory}
              disabled={!filters.category}
              onChange={(event) =>
                changeFilter("subcategory", event.target.value)
              }
            >
              <option value="">
                {t("materials.allSubcategories")}
              </option>
              {subcategoryOptions.map((subcategory) => (
                <option key={subcategory} value={subcategory}>{subcategory}</option>
              ))}
            </select>
            {subcategoriesLoading ? <span role="status">{t("materialUi.loadingSubcategories")}</span> : filters.category && !subcategoryError && !subcategoryOptions.length ? <span>{t("materialUi.noSubcategories")}</span> : null}
          </label>

          <label className="space-y-1 text-xs text-[#858078]">
            <span>{t("materials.brand")}</span>
            <select
              className={inputClass}
              value={filters.brand}
              onChange={(event) =>
                changeFilter("brand", event.target.value)
              }
            >
              <option value="">{t("materials.allBrands")}</option>
              {brands.map((brand) => (
                <option key={brand}>{brand}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs text-[#858078]">
            <span>{t("materials.status")}</span>
            <select
              className={inputClass}
              value={filters.status}
              onChange={(event) =>
                changeFilter("status", event.target.value)
              }
            >
              <option value="">{t("materials.allStatuses")}</option>
              <option value="Active">{t("materials.active")}</option>
              <option value="Inactive">{t("materials.inactive")}</option>
            </select>
          </label>

          <label className="space-y-1 text-xs text-[#858078]">
            <span>{t("materials.minimumPrice")}</span>
            <input
              type="number"
              min="0"
              className={inputClass}
              value={filters.min}
              onChange={(event) =>
                changeFilter("min", event.target.value)
              }
            />
          </label>

          <label className="space-y-1 text-xs text-[#858078]">
            <span>{t("materials.maximumPrice")}</span>
            <input
              type="number"
              min="0"
              className={inputClass}
              value={filters.max}
              onChange={(event) =>
                changeFilter("max", event.target.value)
              }
            />
          </label>

          <div className="flex items-end">
            <button
              type="button"
              className={buttonClass}
              onClick={() => setFilters(initialFilters)}
            >
              {t("materials.clearFilters")}
            </button>
          </div>
        </div>
      </section>

      {/* Error and Notice */}
      {(categoryError || subcategoryError) && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><span>{materialMessage(t, categoryError || subcategoryError)}</span><button type="button" className={buttonClass} onClick={refresh}>{t("materials.retry")}</button></div>}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <span>{materialMessage(t, error)}</span>

          {!loading && (
            <button
              type="button"
              className={buttonClass}
              onClick={refresh}
              disabled={Boolean(pending)}
            >
              {t("materials.retry")}
            </button>
          )}
        </div>
      )}

      {notice && (
        <p
          role="status"
          className="rounded-lg border border-[#E4E0D8] bg-[#FFFEFA] p-3 text-sm"
        >
          {t(notice)}
        </p>
      )}

      {/* Material Details */}
      {drawer && (
        <MaterialDetailsModal
          key={drawer.id}
          materialId={drawer.id}
          initialEdit={isAdmin && drawer.edit}
          onClose={() => setDrawer(null)}
          onUpdated={() => {
            refresh();
            setNotice("materials.updated");
          }}
        />
      )}

      {/* Add / Edit Material */}
      {isAdmin && showForm && (
        <MaterialForm
          material={selectedMaterial}
          onCancel={() => setShowForm(false)}
          onCreated={() => {
            setShowForm(false);
            refresh();
            setNotice(selectedMaterial ? "materials.updated" : "materials.created");
          }}
        />
      )}

      {/* Materials Table */}
      <section className="overflow-x-auto rounded-xl border border-[#E4E0D8] bg-[#FFFEFA]">
        {loading ? (
          <p
            role="status"
            className="p-6 text-sm text-[#858078]"
          >
            {t("materials.loading")}
          </p>
        ) : materials && materials.length === 0 ? (
          <p className="p-6 text-sm text-[#858078]">
            {t("materials.empty")}
          </p>
        ) : materials && filteredMaterials.length === 0 ? (
          <p className="p-6 text-sm text-[#858078]">
            {t("materials.noResults")}
          </p>
        ) : (
          materials && (
            <table className="w-full min-w-[720px] text-left text-sm text-[#252525]">
              <thead className="border-b border-[#E4E0D8] bg-[#F3F0E7] text-xs text-[#555149]">
                <tr>
                  {[
                    "id",
                    "name",
                    "category",
                    "brand",
                    "status",
                    "action",
                  ].map((column) => (
                    <th
                      key={column}
                      scope="col"
                      className="px-4 py-3"
                    >
                      {t(`materials.${column}`)}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-[#E4E0D8]">
                {filteredMaterials.map((material) => (
                  <tr
                    key={material._id}
                    onClick={() =>
                      setDrawer({ id: material._id, edit: false })
                    }
                    className="cursor-pointer hover:bg-[#FAF9F6]"
                  >
                    <td className="px-4 py-3 font-medium">
                      <button
                        type="button"
                        className="text-left hover:underline focus-visible:outline-2 focus-visible:outline-[#B99550]"
                        onClick={(event) => {
                          event.stopPropagation();
                          setDrawer({
                            id: material._id,
                            edit: false,
                          });
                        }}
                      >
                        {material.materialId || "—"}
                      </button>
                    </td>

                    <td className="px-4 py-3">
                      {material.materialName || "—"}
                    </td>

                    <td className="px-4 py-3">
                      {material.materialCategory || "—"}
                      {material.materialSubcategory && (
                        <span className="block text-xs text-[#858078]">
                          {material.materialSubcategory}
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      {material.brandName || "—"}
                    </td>

                    <td className="px-4 py-3">
                      <span className="rounded-full bg-[#E9E1D1] px-2 py-1 text-xs">
                        {material.materialStatus === "Active"
                          ? t("materials.active")
                          : material.materialStatus === "Inactive"
                          ? t("materials.inactive")
                          : "—"}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      {isAdmin ? (
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={Boolean(pending)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E4E0D8] px-2 py-1 text-xs font-medium text-[#555149] hover:bg-[#E9E1D1] disabled:opacity-50"
                            onClick={(event) => {
                              event.stopPropagation();
                              setDrawer({
                                id: material._id,
                                edit: true,
                              });
                            }}
                          >
                            <Pencil size={14} aria-hidden="true" />
                            {t("materials.edit")}
                          </button>

                          <button
                            type="button"
                            disabled={Boolean(pending)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E4E0D8] px-2 py-1 text-xs font-medium text-[#555149] hover:bg-[#E9E1D1] disabled:opacity-50"
                            onClick={(event) => {
                              event.stopPropagation();
                              changeStatus(material);
                            }}
                          >
                            <Power size={14} aria-hidden="true" />
                            {material.materialStatus === "Active"
                              ? t("materials.deactivate")
                              : t("materials.activate")}
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(pending)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E4E0D8] px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                            onClick={(event) => { event.stopPropagation(); removeMaterial(material); }}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            {t("common.delete")}
                          </button>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        )}
      </section>
    </div>
  );
}
