import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";

test("lead UI switches language while retaining customer data and stored values", async () => {
  const [en, zhCN] = await Promise.all(["en", "zh-CN"].map(async language => JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))));
  const i18n = createInstance();
  await i18n.init({ lng: "en", fallbackLng: "en", interpolation: { escapeValue: false }, resources: { en: { translation: en }, "zh-CN": { translation: zhCN } } });
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Form } = await server.ssrLoadModule("/src/components/leads/LeadForm.jsx");
    const { default: Table } = await server.ssrLoadModule("/src/components/leads/LeadsTable.jsx");
    const { default: View } = await server.ssrLoadModule("/src/components/leads/LeadView.jsx");
    const { validateLeadCreation } = await server.ssrLoadModule("/src/components/leads/leadCreationValidation.js");
    const { default: statuses } = await server.ssrLoadModule("/src/components/leads/leadStatus.jsx");
    const { leadValueLabel, leadErrorLabel } = await server.ssrLoadModule("/src/components/leads/leadDisplay.js");
    const render = element => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, element));
    const lead = { _id: "1", customerName: "Customer 原文", mobileNumber: "9000000001", leadStatus: "Assigned", projectType: "Residential Interior Design", requirementDescription: "Original requirement 原文", remarks: "Original remark 原文" };
    for (const [language, catalog] of [["en", en], ["zh-CN", zhCN], ["en", en]]) {
      await i18n.changeLanguage(language);
      const form = render(React.createElement(Form, { initialData: lead }));
      assert.ok(form.includes(catalog.leadForm.selectProjectType));
      assert.match(form, /value="Residential Interior Design"/);
      const table = render(React.createElement(Table, { leads: [lead] }));
      assert.ok(table.includes(catalog.leads.statuses.assigned));
      assert.ok(table.includes("Customer 原文"));
      const drawer = render(React.createElement(View, { lead, user: { role: "Team Leader" }, teamData: { followUps: [], activities: [], quotations: [{ _id: "q", requirement: "Original quotation 原文", items: [] }] }, onClose() {} }));
      assert.ok(drawer.includes(catalog.leadDrawer.backAssigned));
      assert.ok(drawer.includes(catalog.leadDrawer.noPreviousAssignments) === false);
      assert.ok(drawer.includes("Original requirement 原文"));
      assert.ok(drawer.includes("Original remark 原文"));
      assert.ok(drawer.includes("Original quotation 原文"));
      assert.ok(drawer.includes(catalog.leadDrawer.quoteFields.requirement));
      const invalid = [{ name: "customerName", value: "", type: "text", willValidate: true, validity: { valid: false, valueMissing: true } }];
      assert.equal(validateLeadCreation(invalid, [], i18n.t.bind(i18n))[0].message, i18n.t("leadForm.validation.required", { field: catalog.leads.fields.customerName }));
      assert.equal(leadErrorLabel(i18n.t.bind(i18n), { message: "unknown", fallback: "leads.errors.assignees" }), catalog.leads.errors.assignees);
      for (const [message, expected] of Object.entries(catalog.statusUi.errors)) assert.equal(leadErrorLabel(i18n.t.bind(i18n), { message, fallback: "leads.errors.update" }), expected);
      for (const [message, expected] of Object.entries(catalog.leadDetailUi.errors)) assert.equal(leadErrorLabel(i18n.t.bind(i18n), { message, fallback: "leads.errors.update" }), expected);
      assert.equal(leadValueLabel(i18n.t.bind(i18n), "leadStatus", "won"), "won");
      assert.equal(leadValueLabel(i18n.t.bind(i18n), "leadStatus", "Custom status 原文"), "Custom status 原文");
      for (const status of statuses) assert.ok(i18n.exists(`leads.statuses.${status.toLowerCase().replace(/[\s-]+/g, "")}`), `${language}: ${status}`);
    }
  } finally { await server.close(); }
});
