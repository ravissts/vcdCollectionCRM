import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";
import { readFile } from "node:fs/promises";

test("dashboard and report navigation require their independent permissions", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Sidebar } = await server.ssrLoadModule("/src/components/dashboard/Sidebar.jsx");
    const { permittedViewPage } = await server.ssrLoadModule("/src/components/dashboard/DashboardLayout.jsx");
    for (const [page, key] of [["Dashboard", "dashboard"], ["Salesperson-wise Report", "reports"]]) {
      assert.equal(permittedViewPage(page, { dashboard: false, reports: false }), "Leads");
      assert.equal(permittedViewPage(page, { [key]: true }), page);
    }
    const english = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const instance = i18n.createInstance(); await instance.init({ lng: "en", resources: { en: { translation: english } } });
    for (const role of ["Admin", "Team Leader", "Sales Executive"]) {
      const render = viewAccess => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(Sidebar, { user: { role }, viewAccess })));
      const denied = render({ dashboard: false, reports: false });
      assert.doesNotMatch(denied, />Dashboard<|>Reports</);
      const dashboard = render({ dashboard: true, reports: false });
      assert.match(dashboard, />Dashboard</); assert.doesNotMatch(dashboard, />Reports</);
      const reports = render({ dashboard: false, reports: true });
      assert.doesNotMatch(reports, />Dashboard</); assert.match(reports, />Reports</);
    }
  } finally { await server.close(); }
});
