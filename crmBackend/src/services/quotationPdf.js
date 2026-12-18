const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Lead = require("../models/Lead");
const User = require("../models/User");

const show = (value) => value == null || value === "" ? "-" : String(value);
const money = (value) => value == null || !Number.isFinite(Number(value)) ? "-" : `₹${Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const present = (value) => value != null && value !== "";
const colors = { dark: "#242424", muted: "#666666", border: "#b8b8b8", header: "#eeeeee", accent: "#b8b8b8" };
const findFont = (paths) => paths.find((path) => fs.existsSync(path));
const logoPath = path.resolve(__dirname, "../../../crmFrontend/src/assets/italian-bagga-transparent.png");

async function linkedDetails(quotation) {
  const referenceId = (value) => value?._id || value;
  const find = async (model, value, fields) => {
    const id = referenceId(value);
    if (!mongoose.isObjectIdOrHexString(id)) return null;
    try { return await model.findById(id).select(fields).lean(); } catch { return null; }
  };
  const lead = await find(Lead, quotation.leadId, "leadNumber customerName mobileNumber emailAddress requirements.siteLocation assignedSalesPerson");
  const leadData = lead || (quotation.leadId && typeof quotation.leadId === "object" && !mongoose.isObjectIdOrHexString(quotation.leadId) ? quotation.leadId : {});
  const [creator, sales] = await Promise.all([
    find(User, quotation.createdBy, "name"),
    find(User, leadData.assignedSalesPerson, "name"),
  ]);
  return { lead: leadData, creator: creator?.name || quotation.createdBy?.name, sales: sales?.name || leadData.assignedSalesPerson?.name };
}

function itemSection(item) {
  const type = item.measurementSnapshot?.calculationMethod || item.measurementSnapshot?.measurementType;
  if (["AREA", "VOLUME"].includes(type)) return "A";
  if (["FIXED", "QUANTITY"].includes(type)) return "B";
  return "OTHER";
}

function sectionSummary(items) {
  const numeric = (value) => present(value) && Number.isFinite(Number(value));
  if (!items.every((item) => numeric(item.taxableAmount) && numeric(item.gstAmount))) return null;
  const cents = (value) => Math.round(Number(value) * 100);
  const subtotal = items.reduce((sum, item) => sum + cents(item.taxableAmount), 0);
  const tax = items.reduce((sum, item) => sum + cents(item.gstAmount), 0);
  const split = items.every((item) => item.measurementSnapshot?.sectionGst === true) && tax % 2 === 0;
  return { subtotal: subtotal / 100, tax: tax / 100, split, total: (subtotal + tax) / 100 };
}

function dimensions(item, chinese = false, dimensionUnits = {}, measurementLabels = {}) {
  const values = item.measurementValues instanceof Map ? Object.fromEntries(item.measurementValues) : item.measurementValues || {};
  return ["length", "width", "height"].filter((key) => present(values[key])).map((key) => {
    const unit = item.measurementSnapshot?.dimensionUnit || item.measurementSnapshot?.fields?.find((field) => field.fieldKey === key)?.unit;
    const name = chinese ? measurementLabels[key] || key : key[0].toUpperCase();
    return `${name}: ${values[key]}${unit ? ` ${chinese ? dimensionUnits[unit] || unit : unit}` : ""}`;
  }).join("\n") || "-";
}

async function generateQuotationPdf(quotation, language = "en") {
  const chinese = /^zh(?:-CN)?(?:\b|,|;)/i.test(language || "");
  const catalog = require(`../../../crmFrontend/src/locales/${chinese ? "zh-CN" : "en"}/translation.json`);
  const label = (key) => catalog.quotationPdf[key] || key;
  const unitKeys = { "Sq.ft": "squareFoot", "Sq.m": "squareMeter", Cft: "cubicFoot", "Cu.m": "cubicMeter", Pcs: "pieces", Set: "set", Kg: "kilogram", Ltr: "litre", Box: "box", Roll: "roll", Sheet: "sheet", Point: "point", Job: "job" };
  const unitLabel = (unit) => chinese && unitKeys[unit] ? catalog.materialUi.billingUnits[unitKeys[unit]] : unit;
  const pdfMoney = (value) => chinese ? money(value).replace("₹", "INR ") : money(value);
  const linked = await linkedDetails(quotation);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40, info: { Title: "Quotation" } });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    try {
      const regular = findFont(["C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf", "/System/Library/Fonts/Supplemental/Arial.ttf", "/usr/share/fonts/dejavu/DejaVuSansMono.ttf"]);
      const bold = findFont(["C:/Windows/Fonts/arialbd.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/usr/share/fonts/dejavu/DejaVuSansMono-Bold.ttf"]);
      if (!regular) throw new Error("A Unicode font is required to generate the quotation PDF");
      if (chinese) {
        const cjk = findFont(["C:/Windows/Fonts/msyh.ttc", "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/truetype/noto/NotoSansSC-Regular.ttf", "/usr/share/fonts/google-droid/DroidSansFallback.ttf"]);
        if (!cjk) throw new Error("A Simplified Chinese font is required to generate the quotation PDF");
        const family = cjk.endsWith("msyh.ttc") ? "MicrosoftYaHei" : cjk.endsWith("NotoSansCJK-Regular.ttc") ? "NotoSansCJKsc-Regular" : undefined;
        doc.registerFont("Regular", cjk, family).registerFont("Bold", cjk, family);
      } else doc.registerFont("Regular", regular).registerFont("Bold", bold || regular);
      const left = 40;
      const width = doc.page.width - 80;
      const bottom = () => doc.page.height - 40;
      let y = 40;
      const page = () => { doc.addPage(); y = 40; };
      const ensure = (height) => { if (y + height > bottom()) page(); };
      const text = (value, x, top, options = {}) => doc.text(show(value), x, top, options);

      if (fs.existsSync(logoPath)) doc.image(logoPath, left, y, { fit: [62, 62], align: "center", valign: "center" });
      else doc.fillColor(colors.dark).font("Bold").fontSize(14).text("VCD", left + 9, y + 23, { width: 44, align: "center" });
      doc.fillColor(colors.dark).font("Bold").fontSize(16).text("VCD Collections Showroom", left + 76, y + 1, { width: width - 76 });
      doc.font("Regular").fontSize(9).fillColor(colors.muted);
      text("First Floor, 433, Khasra No. 432, New Delhi, Delhi - 110030", left + 76, y + 24, { width: width - 76 });
      text("+91 8796269600   |   info@vcdcollections.com   |   New Delhi, India", left + 76, y + 39, { width: width - 76 });
      y += 78;
      doc.moveTo(left, y).lineTo(left + width, y).lineWidth(1.5).strokeColor(colors.accent).stroke();
      y += 14;
      doc.fillColor(colors.dark).font(chinese ? "Bold" : "Times-Bold").fontSize(22).text(label("QUOTATION"), left, y, { width, characterSpacing: 1.1 });
      y += 32;
      const date = quotation.createdAt ? new Date(quotation.createdAt) : null;
      const details = [
        ["Quotation ID", quotation.quotationId],
        ["Quotation Date", date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : null],
        ["Customer Name", quotation.customerName || linked.lead.customerName],
        ["Mobile Number", linked.lead.mobileNumber],
        ["Email", linked.lead.emailAddress],
        ["Site Address / Location", linked.lead.requirements?.siteLocation],
        ["Lead ID", linked.lead.leadNumber],
        ["Created By", linked.creator],
        ["Assigned Sales Executive", linked.sales],
        ["Project", quotation.projectType],
        ["Requirement", quotation.requirement],
        ["Estimated Area", present(quotation.estimatedArea) ? `${quotation.estimatedArea} ${chinese ? catalog.materialUi.billingUnits.squareFoot : "sq. ft"}` : null],
      ].filter(([, value]) => present(value));
      doc.font("Regular").fontSize(9.5);
      for (const [label, value] of details) {
        const height = Math.max(18, doc.heightOfString(String(value), { width: width - 155 }) + 8);
        ensure(height);
        doc.strokeColor(colors.border).lineWidth(0.5).rect(left, y, width, height).stroke();
        doc.fillColor(colors.dark).font("Bold"); text(catalog.quotationPdf[label] || label, left + 6, y + 5, { width: 145, lineBreak: false });
        doc.font("Regular"); text(value, left + 155, y + 5, { width: width - 161 });
        y += height;
      }
      y += 16;

      const groups = { A: [], B: [], OTHER: [] };
      for (const item of quotation.items || []) groups[itemSection(item)].push(item);
      const totalWidth = width;
      const areaColumns = [
        { label: "ITEM", weight: 85, get: (item) => item.materialCategory },
        { label: "SUB ITEM / MATERIAL", weight: 100, get: (item) => [item.materialSubcategory, item.materialName].filter(present).join("\n") },
        { label: "DIMENSIONS", weight: 94, get: (item) => dimensions(item, chinese, catalog.materialUi.dimensionUnits, catalog.quotationUi.measurements) },
        { label: "MEASUREMENT", weight: 75, get: (item) => `${show(item.quantity)} ${show(unitLabel(item.unitOfMeasurement))}` },
        { label: "RATE / UNIT", weight: 78, get: (item) => pdfMoney(item.estimatedRate), right: true },
        { label: "AMOUNT", weight: 83, get: (item) => pdfMoney(item.estimatedAmount), right: true },
      ];
      const fixedColumns = [
        { label: "BILLING HEAD", weight: 95, get: (item) => item.materialCategory },
        { label: "SUB ITEM / MATERIAL", weight: 100, get: (item) => [item.materialSubcategory, item.materialName].filter(present).join("\n") },
        { label: "UNIT", weight: 48, get: (item) => unitLabel(item.unitOfMeasurement) },
        { label: "QTY", weight: 42, get: (item) => item.quantity, right: true },
        { label: "RATE / UNIT", weight: 75, get: (item) => pdfMoney(item.estimatedRate), right: true },
        { label: "GST", weight: 50, get: (item) => present(item.gstRate) ? `${item.gstRate}%` : "-", right: true },
        { label: "AMOUNT", weight: 105, get: (item) => pdfMoney(item.estimatedAmount), right: true },
      ];
      function wrap(value, cellWidth) {
        const lines = [];
        for (const paragraph of show(value).split("\n")) {
          let line = "";
          for (const word of paragraph.split(/\s+/)) {
            let part = word;
            while (part) {
              const candidate = line ? `${line} ${part}` : part;
              if (doc.widthOfString(candidate) <= cellWidth) { line = candidate; break; }
              if (line) { lines.push(line); line = ""; continue; }
              let count = 1;
              while (count < part.length && doc.widthOfString(part.slice(0, count + 1)) <= cellWidth) count++;
              lines.push(part.slice(0, count)); part = part.slice(count);
            }
          }
          lines.push(line || (paragraph ? "" : "-"));
        }
        return lines;
      }
      function table(title, items, definitions) {
        if (!items.length) return;
        const factor = totalWidth / definitions.reduce((sum, column) => sum + column.weight, 0);
        const columns = definitions.map((column) => ({ ...column, width: column.weight * factor }));
        function header(continued = false) {
          ensure(70);
          doc.font("Bold").fontSize(11).fillColor(colors.dark).text(`${label(title)}${continued ? ` (${label("continued")})` : ""}`, left, y, { width });
          y += 20;
          const height = 30;
          doc.rect(left, y, width, height).fillAndStroke(colors.header, colors.border);
          let x = left;
          doc.font("Bold").fontSize(7.5).fillColor(colors.dark);
          for (const column of columns) {
            text(label(column.label), x + 4, y + 6, { width: column.width - 8, height: height - 6, align: column.right ? "right" : "left" });
            x += column.width;
          }
          y += height;
        }
        header();
        for (const item of items) {
          doc.font("Regular").fontSize(8.5);
          const lines = columns.map((column) => wrap(column.get(item), column.width - 8));
          const length = Math.max(...lines.map((line) => line.length));
          let offset = 0;
          while (offset < length) {
            if (y + 23 > bottom()) { page(); header(true); }
            const count = Math.min(length - offset, Math.max(1, Math.floor((bottom() - y - 10) / 12)));
            const height = Math.max(23, count * 12 + 10);
            doc.strokeColor(colors.border).lineWidth(0.5).rect(left, y, width, height).stroke();
            let x = left;
            doc.fillColor(colors.dark).font("Regular").fontSize(8.5);
            for (let i = 0; i < columns.length; i++) {
              if (i) doc.moveTo(x, y).lineTo(x, y + height).strokeColor(colors.border).stroke();
              const column = columns[i];
              lines[i].slice(offset, offset + count).forEach((line, index) => text(line, x + 4, y + 5 + index * 12, { width: column.width - 8, align: column.right ? "right" : "left", lineBreak: false }));
              x += column.width;
            }
            y += height;
            offset += count;
          }
        }
        const summary = sectionSummary(items);
        if (summary) {
          const lines = [["Subtotal Excluding GST (after discount)", summary.subtotal], ...(summary.split ? [["CGST (9%)", summary.tax / 2], ["SGST (9%)", summary.tax / 2]] : [["Saved GST", summary.tax]]), ["Total Including GST", summary.total]];
          ensure(lines.length * 18 + 12);
          y += 6;
          for (const [label, value] of lines) summaryLine(label, value);
        }
        y += 14;
      }
      function summaryLine(label, value, boldLine = false) {
        ensure(18);
        doc.font(boldLine ? "Bold" : "Regular").fontSize(9).fillColor(colors.dark);
        text(catalog.quotationPdf[label] || label, left + width - 300, y + 3, { width: 200, lineBreak: false });
        text(pdfMoney(value), left + width - 95, y + 3, { width: 95, align: "right", lineBreak: false });
        y += 18;
      }
      table("SECTION A - AREA / VOLUME BASED ITEMS", groups.A, areaColumns);
      table("SECTION B - FIXED UNIT BASED ITEMS", groups.B, fixedColumns);
      table("OTHER MATERIAL ITEMS", groups.OTHER, fixedColumns);

      ensure(205);
      doc.moveTo(left, y).lineTo(left + width, y).strokeColor(colors.border).stroke();
      y += 8;
      const incompleteSummary = Object.values(groups).some((items) => items.length && !sectionSummary(items));
      if ((incompleteSummary || !(quotation.items || []).length) && present(quotation.subtotal)) summaryLine("Saved Subtotal", quotation.subtotal);
      if (incompleteSummary && present(quotation.totalGst)) summaryLine("Saved Total GST", quotation.totalGst);
      if (present(quotation.discountAmount)) summaryLine("Discount", quotation.discountAmount);
      if (present(quotation.additionalCharges)) summaryLine("Additional Charges", quotation.additionalCharges);
      summaryLine("Total Estimated Cost", quotation.totalEstimatedCost, true);
      ensure(105);
      y += 55;
      doc.moveTo(left, y).lineTo(left + 170, y).moveTo(left + width - 170, y).lineTo(left + width, y).strokeColor(colors.border).stroke();
      doc.font("Regular").fontSize(9).fillColor(colors.muted);
      text(label("Client's Signature"), left, y + 6, { width: 170 });
      text(label("Business Signature"), left + width - 170, y + 6, { width: 170, align: "right" });
      doc.end();
    } catch (error) { doc.destroy(); reject(error); }
  });
}

module.exports = { generateQuotationPdf };
