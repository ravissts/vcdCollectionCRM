import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";

test("salesperson report text supports both languages and preserves names", async () => {
  const catalogs = Object.fromEntries(await Promise.all(["en", "zh-CN"].map(async (language) => [language, JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))])));
  const i18n = createInstance();
  await i18n.init({ lng: "en", fallbackLng: "en", interpolation: { escapeValue: false }, resources: Object.fromEntries(Object.entries(catalogs).map(([key, value]) => [key, { translation: value }])) });
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Report } = await server.ssrLoadModule("/src/pages/SalespersonReport.jsx");
    const { buildSalespersonReport } = await server.ssrLoadModule("/src/components/reports/salespersonReport.js");
    const data = buildSalespersonReport([{ _id: "1", name: "Original Name", role: "Sales Executive" }], [{ _id: "l", assignedSalesPerson: "1", leadStatus: "Won" }]);
    assert.equal(data.rows[0].name, "Original Name");
    assert.equal(data.rows[0].won, 1);
    for (const language of ["en", "zh-CN", "en"]) {
      await i18n.changeLanguage(language);
      const catalog = catalogs[language];
      for (const key of ["salespersonReport", "description", "ownDescription", "serial", "name", "assigned", "won", "lost", "pending", "loading", "loadError", "empty"]) {
        assert.ok(catalog.reports[key], `${language}: ${key}`);
        assert.equal(i18n.t(`reports.${key}`), catalog.reports[key]);
      }
      assert.ok(i18n.t("reports.unclassified", { count: 2 }).includes("2"));
      for (const role of ["Admin", "Team Leader", "Sales Executive"]) {
        const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, React.createElement(Report, { user: { role } })));
        assert.ok(html.includes(catalog.reports.salespersonReport));
        assert.ok(html.includes(role === "Admin" ? catalog.reports.description : catalog.reports.ownDescription));
        assert.ok(html.includes(catalog.reports.loading));
      }
    }
  } finally { await server.close(); }
});
