import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";

test("assignment controls and errors switch languages without changing assignee values", async () => {
  const catalogs = Object.fromEntries(await Promise.all(["en", "zh-CN"].map(async language => [language, JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))])));
  const i18n = createInstance();
  await i18n.init({ lng: "en", fallbackLng: "en", interpolation: { escapeValue: false }, resources: Object.fromEntries(Object.entries(catalogs).map(([language, translation]) => [language, { translation }])) });
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Form } = await server.ssrLoadModule("/src/components/leads/LeadForm.jsx");
    const { default: Bulk } = await server.ssrLoadModule("/src/components/leads/BulkAssignLeadsModal.jsx");
    const { leadErrorLabel } = await server.ssrLoadModule("/src/components/leads/leadDisplay.js");
    const render = element => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, element));
    for (const language of ["en", "zh-CN", "en"]) {
      await i18n.changeLanguage(language);
      const catalog = catalogs[language];
      const form = render(React.createElement(Form, { assignees: [{ _id: "id1", name: "Original Name", role: "Team Leader" }] }));
      assert.ok(form.includes("Original Name"));
      assert.ok(form.includes(catalog.roles["Team Leader"]));
      assert.ok(form.includes('value="id1"'));
      const bulk = render(React.createElement(Bulk, { count: 2, onClose() {}, onAssign() {} }));
      assert.ok(bulk.includes(catalog.leads.assign));
      assert.ok(bulk.includes(catalog.leads.loadingTeam));
      for (const [message, expected] of Object.entries(catalog.assignmentUi.errors)) assert.equal(leadErrorLabel(i18n.t.bind(i18n), { message, fallback: "leads.errors.assign" }), expected);
      for (const key of ["historyError", "noPreviousAssignments", "previousAssignment", "currentAssignee", "unassigned", "updated", "updateButton"]) assert.ok(catalog.leadDrawer[key]);
    }
  } finally { await server.close(); }
});
