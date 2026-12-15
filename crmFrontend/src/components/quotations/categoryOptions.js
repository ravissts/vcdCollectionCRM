export function categoriesFromMaterials(materials) {
  return [...new Set(materials.map((material) => material.materialCategory).filter(Boolean))].sort();
}

export function subcategoriesFromMaterials(materials, category) {
  return [...new Set(materials.filter((material) => material.materialCategory === category).map((material) => material.materialSubcategory).filter(Boolean))].sort();
}

export function activeMaterialsForSelection(materials, category, subcategory) {
  return materials.filter((material) => material.materialStatus === "Active" && material.materialCategory === category && material.materialSubcategory === subcategory);
}
