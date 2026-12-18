import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";

test("report, notifications and import labels switch language while imported values remain intact", async () => {
  const [en, zhCN] = await Promise.all(["en", "zh-CN"].map(async language => JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))));
  const i18n = createInstance();
  await i18n.init({ lng: "en", fallbackLng: "en", interpolation: { escapeValue: false }, resources: { en: { translation: en }, "zh-CN": { translation: zhCN } } });
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Report } = await server.ssrLoadModule("/src/pages/SalespersonReport.jsx");
    const { default: Bell } = await server.ssrLoadModule("/src/components/dashboard/NotificationBell.jsx");
    const { default: Import, ImportResults, importMessage } = await server.ssrLoadModule("/src/pages/ImportLeads.jsx");
    const render = element => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, element));
    for (const [language, catalog] of [["en", en], ["zh-CN", zhCN], ["en", en]]) {
      await i18n.changeLanguage(language);
      assert.ok(render(React.createElement(Report, { user: { role: "Admin" } })).includes(catalog.reports.salespersonReport));
      assert.ok(render(React.createElement(Bell, { onOpenRecord() {} })).includes(i18n.t("notificationUi.bell", { count: 0 })));
      const page = render(React.createElement(Import, { canImport: true }));
      assert.ok(page.includes(catalog.leadImportUi.uploadWorkbook));
      assert.match(page, /accept="\.xlsx,\.xls"/);
      const result = render(React.createElement(ImportResults, { result: { totalRows: 1, imported: 0, failed: 1, duplicates: 0, errors: [{ row: 7, type: "invalid", messages: ["Customer Name: Enter a valid email address", "Original customer value 原文"] }] } }));
      assert.ok(result.includes(catalog.leadImportUi.results));
      assert.ok(result.includes(catalog.leadImportUi.columns["Customer Name"]));
      assert.ok(result.includes(catalog.leadImportUi.messages["Enter a valid email address"]));
      assert.ok(result.includes("Original customer value 原文"));
      assert.equal(importMessage(i18n.t.bind(i18n), "Row 1 must contain Customer Name and Mobile Number headers"), catalog.leadImportUi.messages["Row 1 must contain Customer Name and Mobile Number headers"]);
      assert.ok(importMessage(i18n.t.bind(i18n), "The first worksheet may contain up to 500 data rows").includes("500"));
      assert.equal(importMessage(i18n.t.bind(i18n), "Lead import permission required"), catalog.leadImportExtra.messages["Lead import permission required"]);
      assert.equal(importMessage(i18n.t.bind(i18n), "Number Of Rooms: Enter a non-negative number"), `${catalog.requirements.fields.numberOfRooms}: ${catalog.leadImportUi.messages["Enter a non-negative number"]}`);
      assert.equal(importMessage(i18n.t.bind(i18n), "Customer Name: Path `customerName` is required."), `${catalog.leadImportUi.columns["Customer Name"]}: ${catalog.leadImportExtra.required}`);
      assert.ok(importMessage(i18n.t.bind(i18n), "Property Type: `Custom Value` is not a valid enum value for path `propertyType`.").includes("Custom Value"));
      assert.ok(render(React.createElement(Import, { canImport: false })).includes(catalog.leadImportExtra.messages["Lead import permission required"]));
    }
  } finally { await server.close(); }
});
