export function categoryLabel(category, language) {
  if (language === "zh-CN") return category.translations?.categoryName?.zhCN?.trim() || category.categoryName;
  return category.categoryName;
}
