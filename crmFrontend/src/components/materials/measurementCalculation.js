export const billingUnits = {
  AREA: [{ value: "Sq.ft", label: "Sq. Ft." }, { value: "Sq.m", label: "Sq. Meter" }],
  VOLUME: [{ value: "Cft", label: "Cubic Ft." }, { value: "Cu.m", label: "Cubic Meter" }],
  FIXED: [{ value: "Pcs", label: "PCS" }, { value: "Set", label: "Set" }, { value: "Kg", label: "Kg" }, { value: "Ltr", label: "Litre" }, { value: "Box", label: "Box" }, { value: "Roll", label: "Roll" }, { value: "Sheet", label: "Sheet" }, { value: "Point", label: "Point" }, { value: "Job", label: "Job" }],
};

export function calculateDirectMeasurement(values) {
  const { calculationMethod: method, unitOfMeasurement: unit } = values;
  if (!billingUnits[method]?.some((option) => option.value === unit)) return null;
  const keys = method === "FIXED" ? ["quantity"] : method === "AREA" ? ["length", "width"] : ["length", "width", "height"];
  if (keys.some((key) => values[key] === "" || values[key] == null || !Number.isFinite(Number(values[key])) || Number(values[key]) <= 0)) return null;
  const meters = { MM: 0.001, CM: 0.01, Inches: 0.0254, Feet: 0.3048 };
  if (method !== "FIXED" && !meters[values.dimensionUnit]) return null;
  const factor = method === "FIXED" ? 1 : meters[values.dimensionUnit] / (["Sq.ft", "Cft"].includes(unit) ? 0.3048 : 1);
  const result = keys.reduce((product, key) => product * Number(values[key]) * factor, 1);
  return Number.isFinite(result) && result > 0 ? result : null;
}
