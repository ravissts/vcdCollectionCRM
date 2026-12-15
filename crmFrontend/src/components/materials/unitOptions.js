export function reconcileAllowedUnits(allowedUnits, selected) {
  const options = [...new Set(allowedUnits.filter((unit) => typeof unit === "string" && unit))];
  return { options, selected: options.includes(selected) ? selected : "" };
}
