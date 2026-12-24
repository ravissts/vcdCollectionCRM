const { test } = require("node:test");
const assert = require("node:assert/strict");
const XLSX = require("xlsx");
const { createTemplate, readWorkbook, normalizeMobile } = require("../src/services/leadImportWorkbook");

const headers = ["Customer Name *", "Mobile Number *", "Email Address", "Alternate Contact Number", "Location / City", "Property Type", "Project Type", "Estimated Project Budget", "Expected Start Date", "Requirement / Description"];
function workbook(rows) {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), "Leads");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" });
}

test("template contains exactly the requested columns and dropdown lists", () => {
  const buffer = createTemplate();
  const book = XLSX.read(buffer, { type: "buffer" });
  assert.deepEqual(XLSX.utils.sheet_to_json(book.Sheets.Leads, { header: 1 }), [headers]);
  const zip = XLSX.CFB.read(buffer, { type: "buffer" });
  const xml = zip.FileIndex[zip.FullPaths.indexOf("Root Entry/xl/worksheets/sheet1.xml")].content.toString();
  const styles = zip.FileIndex[zip.FullPaths.indexOf("Root Entry/xl/styles.xml")].content.toString();
  const workbookXml = zip.FileIndex[zip.FullPaths.indexOf("Root Entry/xl/workbook.xml")].content.toString();
  assert.doesNotMatch(xml, /<sheetProtection\b/);
  assert.doesNotMatch(workbookXml, /<workbookProtection\b/);
  assert.match(styles, /<cellXfs\b[^>]*>\s*<xf\b[^>]*applyProtection="1"[^>]*>\s*<protection locked="0"\s*\/>/);
  assert.match(xml, /sqref="F2:F5001"/);
  assert.match(xml, /Residential,Commercial,Office,Villa,Apartment,Other/);
  assert.match(xml, /sqref="G2:G5001"/);
  assert.match(xml, /Residential Interior Design,Commercial Interior Design,Wooden &amp; Modular Furniture Work/);
});

test("import maps every template field and validates required and 10 or 11 digit mobile values", async () => {
  const rows = await readWorkbook(workbook([headers,
    ["Asha", "9876543210", "ASHA@example.com", "9876543211", "Pune", "Villa", "Wooden & Modular Furniture Work", 1000, "2027-01-30", "Modular kitchen"],
    ["", "9876543210"], ["Name", ""], ["Name", "+919876543210"], ["Name", "987654321"], ["Name", "98765-43210"],
  ]));
  assert.deepEqual(rows[0].messages, []);
  const lead = rows[0].lead;
  assert.equal(lead.customerName, "Asha"); assert.equal(lead.mobileNumber, "9876543210");
  assert.equal(lead.emailAddress, "asha@example.com"); assert.equal(lead.alternateContactNumber, "9876543211");
  assert.equal(lead.city, "Pune"); assert.equal(lead.propertyType, "Villa"); assert.equal(lead.projectType, "Wooden & Modular Furniture Work");
  assert.equal(lead.estimatedProjectBudget, 1000); assert.equal(lead.expectedStartDate.toISOString().slice(0, 10), "2027-01-30"); assert.equal(lead.requirementDescription, "Modular kitchen");
  for (const row of rows.slice(1)) assert.ok(row.messages.length, `row ${row.row} must fail`);
});

test("import preserves leading zeroes and rejects malformed primary and alternate numbers", async () => {
  const bad = ["123456789", "123456789012", "1234567890 ", " 1234567890", "98765-43210", "+919876543210", "98765a43210"];
  const [valid, ...invalid] = await readWorkbook(workbook([headers,
    ["Name", "01234567890", "", "09876543210"],
    ...bad.flatMap(value => [["Name", value], ["Name", "9876543210", "", value]]),
  ]));
  assert.deepEqual(valid.messages, []);
  assert.equal(valid.lead.mobileNumber, "01234567890");
  assert.equal(normalizeMobile(valid.lead.mobileNumber), "01234567890");
  assert.equal(valid.lead.alternateContactNumber, "09876543210");
  for (const row of invalid) assert.match(row.messages.join(" "), /10 or 11 digits/);
});
