// Materials store category names, so retain historical names after a rename or deletion.
export function filterCategoryOptions(categories, materials) {
  const options = new Map(categories.map((category) => [category.categoryName, category]));
  for (const material of materials) {
    const name = material.materialCategory;
    if (name && !options.has(name)) options.set(name, { categoryName: name });
  }
  return [...options.values()].sort((a, b) => a.categoryName.localeCompare(b.categoryName));
}

export function filterSubcategoryOptions(subcategories, materials, category) {
  if (!category) return [];
  return [...new Set([
    ...subcategories.map((item) => item.subcategoryName),
    ...materials.filter((item) => item.materialCategory === category).map((item) => item.materialSubcategory),
  ].filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
