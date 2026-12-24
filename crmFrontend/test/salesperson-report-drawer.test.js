import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { readFile } from "node:fs/promises";

test("drawer displays member details, lead fields and report status counts", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { SalespersonReportContent, reportCounts } = await server.ssrLoadModule("/src/components/reports/SalespersonReportDrawer.jsx");
    const leads = ["Won", "Lost", "Assigned", "Closed"].map((leadStatus, i) => ({ _id: String(i), leadNumber: `LD-${i}`, customerName: "Customer", mobileNumber: "1234567890", leadStatus, assignmentDate: "2026-01-01T00:00:00Z", expectedStartDate: "2026-02-01T00:00:00Z" }));
    assert.deepEqual(reportCounts(leads), { assigned: 4, won: 1, lost: 1, pending: 1, closed: 1 });
    const en = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const i18n = createInstance(); await i18n.init({ lng: "en", resources: { en: { translation: en } } });
    const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, React.createElement(SalespersonReportContent, { member: { name: "Asha", email: "asha@example.test", role: "Sales Executive" }, leads })));
    for (const value of ["Asha", "asha@example.test", "LD-0", "Customer", "1234567890", "Assignment Date", "Expected Start Date", "Closed"]) assert.ok(html.includes(value), value);
  } finally { await server.close(); }
});
