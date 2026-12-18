import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";

const fixtures = ["Assigned", "Assigned", "New", "Pending", "Won", "Contacted"].map(leadStatus => ({ leadStatus }));

test("both personal dashboard charts count Assigned as New against all assigned leads", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Chart, myLeadStatusData, statusPercentage } = await server.ssrLoadModule("/src/components/dashboard/MyLeadStatusOverview.jsx");
    const data = myLeadStatusData(fixtures);
    assert.deepEqual(data.map(({ name, value }) => [name, value]), [["New", 3], ["Pending", 1], ["Won", 1], ["Lost", 0], ["Closed", 0], ["Other", 1]]);
    assert.equal(data.reduce((sum, item) => sum + item.value, 0), fixtures.length);
    assert.equal(statusPercentage(data[0].value, fixtures.length), "50.0%");
    assert.equal(statusPercentage(1, fixtures.length), "16.7%");
    assert.equal(statusPercentage(0, 0), "0%");
    assert.equal(myLeadStatusData([]).reduce((sum, item) => sum + item.value, 0), 0);
    assert.equal(fixtures[0].leadStatus, "Assigned");
    const en = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const zh = JSON.parse(await readFile(new URL("../src/locales/zh-CN/translation.json", import.meta.url), "utf8"));
    const instance = i18n.createInstance();
    await instance.init({ lng: "en", fallbackLng: "en", resources: { en: { translation: en }, "zh-CN": { translation: zh } } });
    for (const [language, catalog] of [["en", en], ["zh-CN", zh]]) {
      await instance.changeLanguage(language);
      const render = element => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, element));
      const html = render(React.createElement(Chart, { leads: fixtures }));
      assert.ok(html.includes(catalog.dashboardUi.chartLabels.New));
      assert.ok(html.includes(catalog.dashboardUi.chartLabels.Other));
      assert.match(html, /3 \(50\.0%\)/);
      assert.match(html, /1 \(16\.7%\)/);
      for (const path of ["/src/pages/SalesExecutiveDashboard.jsx", "/src/pages/TeamLeaderDashboard.jsx"]) {
        const { default: Dashboard } = await server.ssrLoadModule(path);
        assert.ok(render(React.createElement(Dashboard, { onOpenLeads() {} })).includes(catalog.dashboardUi.myStatusOverview));
      }
    }
    const { countLeadOverview } = await server.ssrLoadModule("/src/components/dashboard/leadOverview.js");
    assert.equal(countLeadOverview(fixtures).New, 1);
  } finally { await server.close(); }
});
