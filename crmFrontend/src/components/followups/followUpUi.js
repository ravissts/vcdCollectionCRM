export function followUpMessage(t, message) {
  if (typeof message === "string" && message.startsWith("You cannot update: ")) {
    return t("followUpUi.cannotUpdateFields", { fields: message.slice("You cannot update: ".length) });
  }
  return t("followUpUi.messages", { returnObjects: true })?.[message] || t("followUpUi.extraMessages", { returnObjects: true })?.[message] || t("followUpUi.accessMessages", { returnObjects: true })?.[message] || message;
}

export function followUpStatus(t, status) {
  return t(`followUpUi.statuses.${status}`, { defaultValue: status || "—" });
}

export function followUpType(t, type) {
  return t(`followUpUi.types.${type}`, { defaultValue: type || "—" });
}
