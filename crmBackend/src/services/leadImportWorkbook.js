const XLSX = require("xlsx");
const Lead = require("../models/Lead");

const maxRows = 5000;
const requiredFields = ["customerName", "mobileNumber"];
const columns = Object.entries(Lead.schema.paths)
  .filter(([path]) => !["_id", "__v", "leadNumber", "assignmentWorkspace", "createdAt", "updatedAt"].includes(path))
  .map(([path, schemaType]) => {
    const field = path.split(".").pop();
    const label = field.replace(/([a-z])([A-Z])/g, "$1 $2");
    return {
      path,
      label: label[0].toUpperCase() + label.slice(1),
      type: schemaType.instance,
    };
  });

const templateColumns = [
  ["customerName", "Customer Name *"],
  ["mobileNumber", "Mobile Number *"],
  ["emailAddress", "Email Address"],
  ["alternateContactNumber", "Alternate Contact Number"],
  ["city", "Location / City"],
  ["propertyType", "Property Type"],
  ["projectType", "Project Type"],
  ["estimatedProjectBudget", "Estimated Project Budget"],
  ["expectedStartDate", "Expected Start Date"],
  ["requirementDescription", "Requirement / Description"],
].map(([path, label]) => ({ ...columns.find((column) => column.path === path), label }));

const headerKey = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const headers = new Map(columns.flatMap((column) => [
  [headerKey(column.label), column],
  [headerKey(column.path), column],
]));
for (const column of templateColumns) headers.set(headerKey(column.label), column);

function normalizeMobile(value) {
  const number = String(value ?? "").trim().replace(/[\s().-]/g, "");
  if (/^\d{10,11}$/.test(number)) return number;
  if (/^(?:\+91|0091|91)\d{10}$/.test(number)) return number.slice(-10);
  return number.replace(/^00/, "+");
}

function readDate(value, date1904) {
  if (typeof value === "number") {
    const parts = XLSX.SSF.parse_date_code(value, { date1904 });
    if (!parts || (!date1904 && value < 1)) throw new Error("Enter a valid Excel date");
    value = [parts.y, parts.m, parts.d]
      .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, "0"))
      .join("-");
  }

  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error("Enter a valid date in YYYY-MM-DD format");
  }
  return date;
}

function readValue(column, value, date1904) {
  const { path, type } = column;
  if (path === "mobileNumber" || path === "alternateContactNumber") {
    const mobile = String(value);
    if (!/^\d{10,11}$/.test(mobile)) throw new Error("Enter 10 or 11 digits only");
    return mobile;
  }
  if (path === "emailAddress") {
    const email = String(value).toLowerCase();
    const validEmail = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
    if (email.length > 254 || email.indexOf("@") > 64 || !validEmail.test(email)) {
      throw new Error("Enter a valid email address");
    }
    return email;
  }
  if (type === "Date") return readDate(value, date1904);
  if (type === "Number") {
    if (!/^\d+(?:\.\d+)?$/.test(value) && typeof value !== "number") {
      throw new Error("Enter a non-negative number");
    }
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0) throw new Error("Enter a non-negative number");
    return number;
  }
  if (type === "Boolean") {
    const flag = String(value).toLowerCase();
    if (["true", "yes", "1"].includes(flag)) return true;
    if (["false", "no", "0"].includes(flag)) return false;
    throw new Error("Enter Yes or No");
  }
  return String(value);
}

async function readWorkbook(buffer) {
  const signature = buffer.subarray(0, 8).toString("hex");
  const isZip = signature.startsWith("504b0304");
  const isCompoundFile = signature === "d0cf11e0a1b11ae1";
  const isLegacyBiff = /^(?:0900|0902|0904|0908)/.test(signature);
  if (!isZip && !isCompoundFile && !isLegacyBiff) {
    throw new Error("Upload an Excel workbook (.xlsx or .xls)");
  }

  const workbook = XLSX.read(buffer, { type: "buffer", sheets: 0, sheetRows: maxRows + 2 });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet?.["!ref"]) throw new Error("The first worksheet is empty");
  const range = XLSX.utils.decode_range(sheet["!fullref"] || sheet["!ref"]);
  if (range.e.r > maxRows) throw new Error(`The first worksheet may contain up to ${maxRows} data rows`);
  const rows = XLSX.utils.sheet_to_json(sheet, {
    header: 1, range: 0, raw: true, blankrows: true,
  });
  const mappedColumns = (rows.shift() || []).map((value) => headers.get(headerKey(value)));
  const mappedPaths = mappedColumns.filter(Boolean).map((column) => column.path);
  if (new Set(mappedPaths).size !== mappedPaths.length) {
    throw new Error("Each supported column may appear only once");
  }
  if (!requiredFields.every((path) => mappedPaths.includes(path))) {
    throw new Error("Row 1 must contain Customer Name and Mobile Number headers");
  }

  const date1904 = workbook.Workbook?.WBProps?.date1904;
  const leads = [];
  for (const [index, cells] of rows.entries()) {
    if (!cells.some((value) => String(value ?? "").trim())) continue;

    const lead = new Lead();
    const messages = [];
    mappedColumns.forEach((column, position) => {
      if (!column) return;
      const isMobile = column.path === "mobileNumber" || column.path === "alternateContactNumber";
      const value = !isMobile && typeof cells[position] === "string" ? cells[position].trim() : cells[position];
      if (value == null || value === "") return;
      try {
        lead.set(column.path, readValue(column, value, date1904));
      } catch (error) {
        messages.push(`${column.label}: ${error.message}`);
      }
    });
    lead.leadStatus = "New";
    try {
      await lead.validate();
    } catch (validation) {
      if (validation.name !== "ValidationError") throw validation;
      for (const error of Object.values(validation.errors)) {
        const label = columns.find((column) => column.path === error.path)?.label || error.path;
        if (!messages.some((message) => message.startsWith(`${label}:`))) {
          messages.push(`${label}: ${error.message.slice(0, 250)}`);
        }
      }
    }
    leads.push({ row: index + 2, lead, messages });
  }
  return leads;
}

function createTemplate() {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([templateColumns.map((column) => column.label)]);
  sheet["!cols"] = templateColumns.map(({ label }) => ({ wch: Math.max(18, label.length + 3) }));
  XLSX.utils.book_append_sheet(workbook, sheet, "Leads");
  const zip = XLSX.CFB.read(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }), { type: "buffer" });
  const styles = zip.FileIndex[zip.FullPaths.indexOf("Root Entry/xl/styles.xml")];
  styles.content = Buffer.from(styles.content.toString("utf8").replace(/(<cellXfs\b[^>]*>\s*)<xf\b([^>]*?)\s*\/>/, '$1<xf$2 applyProtection="1"><protection locked="0"/></xf>'));
  styles.size = styles.content.length;
  const worksheet = zip.FileIndex[zip.FullPaths.indexOf("Root Entry/xl/worksheets/sheet1.xml")];
  const validations = '<dataValidations count="2"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="F2:F5001"><formula1>"Residential,Commercial,Office,Villa,Apartment,Other"</formula1></dataValidation><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="G2:G5001"><formula1>"Residential Interior Design,Commercial Interior Design,Wooden &amp; Modular Furniture Work"</formula1></dataValidation></dataValidations>';
  worksheet.content = Buffer.from(worksheet.content.toString("utf8").replace(/<ignoredErrors>|<\/worksheet>/, (tag) => `${validations}${tag}`));
  worksheet.size = worksheet.content.length;
  return XLSX.CFB.write(zip, { type: "buffer", fileType: "zip" });
}

module.exports = { createTemplate, normalizeMobile, readWorkbook };
