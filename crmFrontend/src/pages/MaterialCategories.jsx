
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { categoryLabel } from "../components/materials/categoryLabel";
import { localizeMaterialValidity, materialMessage } from "../components/materials/materialUi";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Power,
  Layers,
  ChevronDown,
  ChevronRight,
} from "lucide-react";

import {
  getAllCategories,
  createCategory,
  updateCategory,
  updateCategoryStatus,
  deleteCategory,
  getSubcategories,
  createSubcategory,
  updateSubcategory,
  updateSubcategoryStatus,
  deleteSubcategory,
} from "../services/materialCategoryService";

const inputClass =
  "w-full rounded-lg border border-[#E4E0D8] bg-white px-3 py-2 text-sm text-[#252525] outline-none focus:border-[#B99550]";

const buttonClass =
  "inline-flex items-center gap-2 rounded-lg border border-[#E4E0D8] px-3 py-2 text-sm font-medium text-[#555149] transition hover:bg-[#E9E1D1] disabled:cursor-not-allowed disabled:opacity-50";

const initialCategoryForm = {
  categoryName: "",
  categoryNameZhCN: "",
};

const initialSubcategoryForm = {
  subcategoryName: "",
};

function MaterialCategories({ user }) {
  const { t, i18n } = useTranslation();
  const categoryFormRef = useRef(null);
  const subcategoryFormRef = useRef(null);
  useEffect(() => {
    for (const form of [categoryFormRef.current, subcategoryFormRef.current]) {
      for (const field of Array.from(form?.elements || [])) {
        if (field.validity?.customError) localizeMaterialValidity(field, t);
      }
    }
  }, [t]);
  const isAdmin = user?.role === "Admin";

  const [categories, setCategories] = useState([]);
  const [subcategoriesByCategory, setSubcategoriesByCategory] = useState({});
  const [expandedCategories, setExpandedCategories] = useState({});

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [loading, setLoading] = useState(true);
  const [loadingSubcategories, setLoadingSubcategories] = useState({});
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [categoryModal, setCategoryModal] = useState(false);
  const [subcategoryModal, setSubcategoryModal] = useState(false);

  const [editingCategory, setEditingCategory] = useState(null);
  const [editingSubcategory, setEditingSubcategory] = useState(null);
  const [subcategoryParentCategory, setSubcategoryParentCategory] =
    useState(null);

  const [categoryForm, setCategoryForm] = useState(initialCategoryForm);
  const [subcategoryForm, setSubcategoryForm] = useState(
    initialSubcategoryForm
  );

  // Load subcategories belonging to one category
  const loadSubcategories = async (categoryId) => {
    if (!categoryId) return;

    try {
      setLoadingSubcategories((prev) => ({
        ...prev,
        [categoryId]: true,
      }));

      const response = await getSubcategories(categoryId);

      setSubcategoriesByCategory((prev) => ({
        ...prev,
        [categoryId]: response?.data || [],
      }));
    } catch (err) {
      setError(err.message || "Unable to load subcategories.");
    } finally {
      setLoadingSubcategories((prev) => ({
        ...prev,
        [categoryId]: false,
      }));
    }
  };

  // Load all categories and their subcategories
  const loadCategories = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getAllCategories();
      const list = response?.data || [];

      setCategories(list);

      // Load each category's own subcategories
      const results = await Promise.all(
        list.map(async (category) => {
          try {
            const subResponse = await getSubcategories(category._id);

            return {
              categoryId: category._id,
              data: subResponse?.data || [],
            };
          } catch (err) {
            return {
              categoryId: category._id,
              data: [],
              error: err.message || "Unable to load subcategories.",
            };
          }
        })
      );

      const groupedSubcategories = {};

      results.forEach((item) => {
        groupedSubcategories[item.categoryId] = item.data;
      });

      setSubcategoriesByCategory(groupedSubcategories);
      const failed = results.find((item) => item.error);
      if (failed) setError(failed.error);
    } catch (err) {
      setError(err.message || "Unable to load categories.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  // Expand or collapse a category
  const toggleCategory = (categoryId) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [categoryId]: !prev[categoryId],
    }));
  };

  // Search and status filter
  const filteredCategories = categories.filter((category) => {
    const matchesSearch = category.categoryName
      ?.toLowerCase()
      .includes(search.toLowerCase());

    const matchesStatus =
      statusFilter === "All" || category.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  // Open category modal
  const openCategoryModal = (category = null) => {
    setEditingCategory(category);

    setCategoryForm(
      category
        ? {
            categoryName: category.categoryName || "",
            categoryNameZhCN: category.translations?.categoryName?.zhCN || "",
          }
        : initialCategoryForm
    );

    setCategoryModal(true);
  };

  // Create or update category
  const handleCategorySubmit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setNotice("");

      const categoryData = {
        categoryName: categoryForm.categoryName.trim(),
        translations: { categoryName: { zhCN: categoryForm.categoryNameZhCN.trim() } },
      };

      if (editingCategory) {
        await updateCategory(editingCategory._id, categoryData);
        setNotice("Category updated successfully.");
      } else {
        await createCategory(categoryData);
        setNotice("Category created successfully.");
      }

      setCategoryModal(false);
      setEditingCategory(null);
      setCategoryForm(initialCategoryForm);

      await loadCategories();
    } catch (err) {
      setError(err.message || "Unable to save category.");
    } finally {
      setSaving(false);
    }
  };

  // Activate / Deactivate category
  const handleCategoryStatus = async (category) => {
    const nextStatus =
      category.status === "Active" ? "Inactive" : "Active";

    try {
      setError("");
      setNotice("");

      await updateCategoryStatus(category._id, nextStatus);

      setNotice(`Category ${nextStatus.toLowerCase()} successfully.`);
      await loadCategories();
    } catch (err) {
      setError(err.message || "Unable to update category status.");
    }
  };

  // Delete category
  const handleDeleteCategory = async (category) => {
    const confirmed = window.confirm(
      t("materialUi.confirmDelete", { name: category.categoryName })
    );

    if (!confirmed) return;

    try {
      setError("");
      setNotice("");

      await deleteCategory(category._id);

      setSubcategoriesByCategory((prev) => {
        const updated = { ...prev };
        delete updated[category._id];
        return updated;
      });

      setExpandedCategories((prev) => {
        const updated = { ...prev };
        delete updated[category._id];
        return updated;
      });

      setNotice("Category deleted successfully.");
      await loadCategories();
    } catch (err) {
      setError(err.message || "Unable to delete category.");
    }
  };

  // Open subcategory modal for a particular category
  const openSubcategoryModal = (category, subcategory = null) => {
    setSubcategoryParentCategory(category);
    setEditingSubcategory(subcategory);

    setSubcategoryForm(
      subcategory
        ? {
            subcategoryName: subcategory.subcategoryName || "",
          }
        : initialSubcategoryForm
    );

    setExpandedCategories((prev) => ({
      ...prev,
      [category._id]: true,
    }));

    setSubcategoryModal(true);
  };

  // Create or update subcategory
  const handleSubcategorySubmit = async (event) => {
    event.preventDefault();

    if (!subcategoryParentCategory?._id) return;

    try {
      setSaving(true);
      setError("");
      setNotice("");

      const subcategoryData = {
        subcategoryName: subcategoryForm.subcategoryName.trim(),
      };

      if (editingSubcategory) {
        await updateSubcategory(
          editingSubcategory._id,
          subcategoryData
        );

        setNotice("Subcategory updated successfully.");
      } else {
        await createSubcategory(
          subcategoryParentCategory._id,
          subcategoryData
        );

        setNotice("Subcategory created successfully.");
      }

      setSubcategoryModal(false);
      setEditingSubcategory(null);
      setSubcategoryForm(initialSubcategoryForm);

      await loadSubcategories(subcategoryParentCategory._id);

      setSubcategoryParentCategory(null);
    } catch (err) {
      setError(err.message || "Unable to save subcategory.");
    } finally {
      setSaving(false);
    }
  };

  // Activate / Deactivate subcategory
  const handleSubcategoryStatus = async (subcategory, categoryId) => {
    const nextStatus =
      subcategory.status === "Active" ? "Inactive" : "Active";

    try {
      setError("");
      setNotice("");

      await updateSubcategoryStatus(subcategory._id, nextStatus);

      setNotice(
        `Subcategory ${nextStatus.toLowerCase()} successfully.`
      );

      await loadSubcategories(categoryId);
    } catch (err) {
      setError(err.message || "Unable to update subcategory status.");
    }
  };

  // Delete subcategory
  const handleDeleteSubcategory = async (subcategory, categoryId) => {
    const confirmed = window.confirm(
      t("materialUi.confirmDelete", { name: subcategory.subcategoryName })
    );

    if (!confirmed) return;

    try {
      setError("");
      setNotice("");

      await deleteSubcategory(subcategory._id);

      setNotice("Subcategory deleted successfully.");

      await loadSubcategories(categoryId);
    } catch (err) {
      setError(err.message || "Unable to delete subcategory.");
    }
  };

  return (
    <div className="min-h-full bg-[#F3F0E7] p-4 md:p-6">
      {/* Page Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#252525]">
            {t("materialUi.categoriesTitle")}
          </h1>

          <p className="mt-1 text-sm text-[#858078]">
            {t("materialUi.categoriesDescription")}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => openCategoryModal()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#252525] px-4 py-2.5 text-sm font-medium text-white"
          >
            <Plus size={16} />
            {t("materialUi.addCategory")}
          </button>
        )}
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {materialMessage(t, error)}
        </div>
      )}

      {/* Success Message */}
      {notice && (
        <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {materialMessage(t, notice)}
        </div>
      )}

      {/* Categories and their Subcategories */}
      <section className="overflow-hidden rounded-xl border border-[#E4E0D8] bg-[#FFFEFA]">
        {/* Search and Filter */}
        <div className="border-b border-[#E4E0D8] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold text-[#252525]">
              {t("materialUi.categoriesCount", { count: filteredCategories.length })}
            </h2>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#858078]"
              />

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("materialUi.searchCategory")}
                className={`${inputClass} pl-9`}
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={inputClass}
            >
              <option value="All">{t("materialUi.allStatus")}</option>
              <option value="Active">{t("materials.active")}</option>
              <option value="Inactive">{t("materials.inactive")}</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="p-8 text-center text-sm text-[#858078]">
            {t("materialUi.loadingCategories")}
          </p>
        ) : filteredCategories.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#858078]">
            {t("materialUi.noCategories")}
          </p>
        ) : (
          <div className="divide-y divide-[#E4E0D8]">
            {filteredCategories.map((category) => {
              const isExpanded = !!expandedCategories[category._id];

              const categorySubcategories =
                subcategoriesByCategory[category._id] || [];

              return (
                <div key={category._id} className="p-4 md:p-5">
                  {/* Category Row */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => toggleCategory(category._id)}
                        className="rounded-md p-1 text-[#858078] hover:bg-[#F1EEE7]"
                        title={t(isExpanded ? "materialUi.collapse" : "materialUi.expand")}
                      >
                        {isExpanded ? (
                          <ChevronDown size={19} />
                        ) : (
                          <ChevronRight size={19} />
                        )}
                      </button>

                      <div className="rounded-lg bg-[#E9E1D1] p-2 text-[#8B713E]">
                        <Layers size={19} />
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#252525]">
                          {categoryLabel(category, i18n.resolvedLanguage)}
                        </p>

                        <p className="mt-1 text-xs text-[#858078]">
                          {t("materialUi.subcategoriesCount", { count: categorySubcategories.length })}
                        </p>
                      </div>

                      <span
                        className={`rounded-full px-2.5 py-1 text-xs ${
                          category.status === "Active"
                            ? "bg-green-50 text-green-700"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {category.status === "Active" ? t("materials.active") : category.status === "Inactive" ? t("materials.inactive") : category.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openSubcategoryModal(category)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#252525] px-3 py-2 text-xs font-medium text-white"
                          >
                            <Plus size={14} />
                            {t("materialUi.addSubcategory")}
                          </button>

                          <button
                            type="button"
                            title={t("materialUi.editCategory")}
                            onClick={() => openCategoryModal(category)}
                            className="rounded-md p-2 text-[#777168] hover:bg-[#E9E1D1]"
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            type="button"
                            title={t("materialUi.toggleStatus")}
                            onClick={() => handleCategoryStatus(category)}
                            className="rounded-md p-2 text-[#777168] hover:bg-[#E9E1D1]"
                          >
                            <Power size={15} />
                          </button>

                          <button
                            type="button"
                            title={t("materialUi.deleteCategory")}
                            onClick={() => handleDeleteCategory(category)}
                            className="rounded-md p-2 text-red-500 hover:bg-red-50"
                          >
                            <Trash2 size={15} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Category-wise Subcategories */}
                  {isExpanded && (
                    <div className="ml-5 mt-4 border-l-2 border-[#E9E1D1] pl-4 md:ml-8 md:pl-5">
                      {loadingSubcategories[category._id] ? (
                        <p className="py-3 text-sm text-[#858078]">
                          {t("materialUi.loadingSubcategories")}
                        </p>
                      ) : categorySubcategories.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[#E4E0D8] bg-[#FAF8F3] p-4">
                          <p className="text-sm text-[#858078]">
                            {t("materialUi.noSubcategories")}
                          </p>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => openSubcategoryModal(category)}
                              className="mt-2 text-sm font-medium text-[#8B713E] hover:underline"
                            >
                              {t("materialUi.addFirstSubcategory")}
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {categorySubcategories.map((subcategory) => (
                            <div
                              key={subcategory._id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E0D8] bg-[#FAF8F3] p-3"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="rounded-lg bg-[#F1EEE7] p-2 text-[#8B713E]">
                                  <Layers size={16} />
                                </div>

                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium text-[#252525]">
                                    {subcategory.subcategoryName}
                                  </p>

                                  <span
                                    className={`mt-1 inline-block rounded-full px-2.5 py-1 text-xs ${
                                      subcategory.status === "Active"
                                        ? "bg-green-50 text-green-700"
                                        : "bg-gray-100 text-gray-600"
                                    }`}
                                  >
                                    {subcategory.status === "Active" ? t("materials.active") : subcategory.status === "Inactive" ? t("materials.inactive") : subcategory.status}
                                  </span>
                                </div>
                              </div>

                              {isAdmin && (
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    title={t("materialUi.editSubcategory")}
                                    onClick={() =>
                                      openSubcategoryModal(
                                        category,
                                        subcategory
                                      )
                                    }
                                    className="rounded-md p-2 text-[#777168] hover:bg-[#E9E1D1]"
                                  >
                                    <Pencil size={15} />
                                  </button>

                                  <button
                                    type="button"
                                    title={t("materialUi.toggleStatus")}
                                    onClick={() =>
                                      handleSubcategoryStatus(
                                        subcategory,
                                        category._id
                                      )
                                    }
                                    className="rounded-md p-2 text-[#777168] hover:bg-[#E9E1D1]"
                                  >
                                    <Power size={15} />
                                  </button>

                                  <button
                                    type="button"
                                    title={t("materialUi.deleteSubcategory")}
                                    onClick={() =>
                                      handleDeleteSubcategory(
                                        subcategory,
                                        category._id
                                      )
                                    }
                                    className="rounded-md p-2 text-red-500 hover:bg-red-50"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Category Modal */}
      {categoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            ref={categoryFormRef}
            onSubmit={handleCategorySubmit}
            onInvalid={(event) => localizeMaterialValidity(event.target, t)}
            onInput={(event) => event.target.setCustomValidity?.("")}
            className="w-full max-w-md rounded-xl bg-[#FFFEFA] p-5 shadow-xl"
          >
            <h3 className="mb-4 text-lg font-semibold text-[#252525]">
              {t(editingCategory ? "materialUi.editCategoryTitle" : "materialUi.addCategory")}
            </h3>

            <label className="mb-1 block text-sm font-medium text-[#555149]">
              {t("materialUi.categoryName")} *
            </label>

            <input
              required
              value={categoryForm.categoryName}
              onChange={(e) =>
                setCategoryForm({
                  ...categoryForm,
                  categoryName: e.target.value,
                })
              }
              className={inputClass}
              placeholder={t("materialUi.enterCategory")}
            />

            <label className="mb-1 mt-4 block text-sm font-medium text-[#555149]" htmlFor="category-name-zh">{t("materialUi.chineseCategoryName")}</label>
            <input id="category-name-zh" value={categoryForm.categoryNameZhCN} onChange={(event) => setCategoryForm({ ...categoryForm, categoryNameZhCN: event.target.value })} className={inputClass} />

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCategoryModal(false)}
                className={buttonClass}
                disabled={saving}
              >
                {t("common.cancel")}
              </button>

              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#252525] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {saving ? t("common.saving") : t("materialUi.saveCategory")}
              </button>
            </div>
          </form>
        </div>
      )}


      {/* Subcategory Modal */}
      {subcategoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            ref={subcategoryFormRef}
            onSubmit={handleSubcategorySubmit}
            onInvalid={(event) => localizeMaterialValidity(event.target, t)}
            onInput={(event) => event.target.setCustomValidity?.("")}
            className="w-full max-w-md rounded-xl bg-[#FFFEFA] p-5 shadow-xl"
          >
            <h3 className="mb-1 text-lg font-semibold text-[#252525]">
              {t(editingSubcategory ? "materialUi.editSubcategoryTitle" : "materialUi.addSubcategory")}
            </h3>

            <p className="mb-4 text-sm text-[#858078]">
              {t("materialUi.categoryLabel")}: {subcategoryParentCategory && categoryLabel(subcategoryParentCategory, i18n.resolvedLanguage)}
            </p>

            <label className="mb-1 block text-sm font-medium text-[#555149]">
              {t("materialUi.subcategoryName")} *
            </label>

            <input
              required
              value={subcategoryForm.subcategoryName}
              onChange={(e) =>
                setSubcategoryForm({
                  ...subcategoryForm,
                  subcategoryName: e.target.value,
                })
              }
              className={inputClass}
              placeholder={t("materialUi.enterSubcategory")}
            />

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setSubcategoryModal(false);
                  setEditingSubcategory(null);
                  setSubcategoryParentCategory(null);
                  setSubcategoryForm(initialSubcategoryForm);
                }}
                className={buttonClass}
                disabled={saving}
              >
                {t("common.cancel")}
              </button>

              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#252525] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {saving ? t("common.saving") : t("materialUi.saveSubcategory")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default MaterialCategories;
