import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";

test("follow-up and quotation labels switch without changing notes or stored choices", async () => {
  const [en, zhCN] = await Promise.all(["en", "zh-CN"].map(async language => JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))));
  const i18n = createInstance();
  await i18n.init({ lng: "en", fallbackLng: "en", interpolation: { escapeValue: false }, resources: { en: { translation: en }, "zh-CN": { translation: zhCN } } });
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: FollowUps } = await server.ssrLoadModule("/src/pages/FollowUps.jsx");
    const { default: FollowUpForm } = await server.ssrLoadModule("/src/components/followups/FollowUpForm.jsx");
    const { default: LeadFollowUps } = await server.ssrLoadModule("/src/components/leads/LeadFollowUps.jsx");
    const { default: Quotations } = await server.ssrLoadModule("/src/pages/Quotations.jsx");
    const { default: QuotationForm } = await server.ssrLoadModule("/src/components/quotations/QuotationForm.jsx");
    const { followUpMessage, followUpStatus, followUpType } = await server.ssrLoadModule("/src/components/followups/followUpUi.js");
    const { quotationMessage } = await server.ssrLoadModule("/src/components/quotations/quotationUi.js");
    const render = element => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, element));
    const lead = { _id: "lead", leadNumber: "LD-1", customerName: "Customer 原文" };
    const followUp = { _id: "f", leadId: lead, status: "Completed", followUpType: "Site Visit", discussionNotes: "Original notes 原文" };
    const quotation = { _id: "q", leadId: lead, customerName: lead.customerName, requirement: "Original requirement 原文", salespersonRemarks: "Original remarks 原文", items: [{ _id: "i", materialId: "m", materialName: "Original material 原文", materialCategory: "Category", materialSubcategory: "Subcategory", quantity: 1, estimatedRate: 10, unitOfMeasurement: "Pcs", measurementSnapshot: { calculationVersion: 3, calculationMethod: "FIXED" }, measurementValues: { quantity: 1 } }] };
    for (const [language, catalog] of [["en", en], ["zh-CN", zhCN], ["en", en]]) {
      await i18n.changeLanguage(language);
      assert.ok(render(React.createElement(FollowUps, { user: { role: "Admin" } })).includes(catalog.followUpUi.title));
      const form = render(React.createElement(FollowUpForm, { fixedLead: lead, followUp }));
      assert.ok(form.includes(catalog.followUpUi.notes)); assert.ok(form.includes("Original notes 原文"));
      assert.match(form, /value="Completed" selected/); assert.match(form, /value="Site Visit" selected/);
      assert.ok(render(React.createElement(LeadFollowUps, { lead, user: { role: "Admin" }, canManage: true, access: { create: true } })).includes(catalog.followUpUi.addLead));
      assert.ok(render(React.createElement(Quotations, { user: { role: "Admin", id: "a" } })).includes(catalog.quotations.title));
      const quoteForm = render(React.createElement(QuotationForm, { user: { role: "Admin", id: "a" }, quotation }));
      assert.ok(quoteForm.includes(catalog.quotations.edit));
      assert.equal(followUpStatus(i18n.t.bind(i18n), "Completed"), catalog.followUpUi.statuses.Completed);
      assert.equal(followUpType(i18n.t.bind(i18n), "Site Visit"), catalog.followUpUi.types["Site Visit"]);
      assert.equal(followUpMessage(i18n.t.bind(i18n), "Follow-up saved."), catalog.followUpUi.messages["Follow-up saved."]);
      for (const key of ["Site visit scheduling permission required", "Account is inactive or unavailable", "Unable to verify follow-up permissions", "Follow-up view permission required", "Follow-up create permission required", "Follow-up update permission required", "Invalid follow-up data", "Failed to fetch"]) {
        assert.equal(followUpMessage(i18n.t.bind(i18n), key), catalog.followUpUi.extraMessages[key]);
      }
      assert.equal(followUpMessage(i18n.t.bind(i18n), "Lead visibility required"), catalog.followUpUi.accessMessages["Lead visibility required"]);
      assert.equal(followUpMessage(i18n.t.bind(i18n), "You cannot update: customField"), i18n.t("followUpUi.cannotUpdateFields", { fields: "customField" }));
      assert.equal(followUpMessage(i18n.t.bind(i18n), "Custom follow-up error"), "Custom follow-up error");
      assert.equal(i18n.t("followUpUi.siteVisitPermission"), catalog.followUpUi.siteVisitPermission);
      for (const [value, label] of Object.entries(catalog.followUpUi.types)) {
        assert.equal(followUpType(i18n.t.bind(i18n), value), label);
        assert.ok(form.includes(label));
      }
      for (const [value, label] of Object.entries(catalog.followUpUi.statuses)) {
        assert.equal(followUpStatus(i18n.t.bind(i18n), value), label);
        assert.ok(form.includes(label));
      }
      assert.equal(quotationMessage(i18n.t.bind(i18n), "Quotation not found or access denied"), catalog.quotationUi.messages["Quotation not found or access denied"]);
      assert.equal(quotationMessage(i18n.t.bind(i18n), "Quotation permission required"), catalog.quotationUi.extraMessages["Quotation permission required"]);
      assert.equal(quotationMessage(i18n.t.bind(i18n), "Custom error"), "Custom error");
    }
  } finally { await server.close(); }
});
