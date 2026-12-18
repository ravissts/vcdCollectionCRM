function selectedDescription(lead, language) {
  const key = /^zh-cn(?:\s*[,;]|$)/i.test(String(language || "")) ? "zhCN" : "en";
  const translated = lead.requirementDescriptionI18n?.[key];
  return typeof translated === "string" && translated.trim() ? translated : lead.requirementDescription;
}

function presentLead(lead, language) {
  const data = lead?.toObject ? lead.toObject() : { ...lead };
  data.requirementDescriptionDisplay = selectedDescription(data, language);
  return data;
}

function validDescriptionTranslations(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) &&
    Object.entries(value).every(([key, item]) => ["sourceLanguage", "en", "zhCN"].includes(key) &&
      typeof item === "string" && (key !== "sourceLanguage" || ["", "en", "zh-CN"].includes(item))));
}

module.exports = { selectedDescription, presentLead, validDescriptionTranslations };
