import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";

test("dashboard labels switch between English and Chinese without translating customer data", async () => {
  const [en, zhCN] = await Promise.all(["en", "zh-CN"].map(async language => JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))));
  const instance = createInstance();
  await instance.init({ lng: "en", fallbackLng: "en", resources: { en: { translation: en }, "zh-CN": { translation: zhCN } } });
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Admin } = await server.ssrLoadModule("/src/pages/AdminDashboard.jsx");
    const { default: Executive } = await server.ssrLoadModule("/src/pages/SalesExecutiveDashboard.jsx");
    const { default: Leader, TeamMemberDetail, TeamPerformanceCard, TeamPerformanceSections } = await server.ssrLoadModule("/src/pages/TeamLeaderDashboard.jsx");
    const { notificationText } = await server.ssrLoadModule("/src/components/dashboard/NotificationBell.jsx");
    const render = element => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, element));
    for (const [language, catalog] of [["en", en], ["zh-CN", zhCN], ["en", en]]) {
      await instance.changeLanguage(language);
      assert.ok(render(React.createElement(Admin, { onOpenLeads() {} })).includes(catalog.dashboardUi.leadStatusOverview));
      assert.ok(render(React.createElement(Executive, { onOpenLeads() {} })).includes(catalog.dashboardUi.myStatusOverview));
      assert.ok(render(React.createElement(Leader, { onOpenLeads() {} })).includes(catalog.dashboardUi.dashboardOverview));
      assert.ok(render(React.createElement(TeamPerformanceSections, { canMonitor: true, team: null, performance: [], number: new Intl.NumberFormat(language) })).includes(catalog.dashboardUi.teamPerformance));
      const detail = render(React.createElement(TeamMemberDetail, { number: new Intl.NumberFormat(language), member: { name: "Asha", leads: [{ _id: "1", customerName: "Fixture Customer", leadStatus: "Custom Status" }] } }));
      assert.ok(detail.includes(catalog.dashboardUi.assignedLeads));
      assert.ok(detail.includes("Fixture Customer"));
      assert.ok(detail.includes("Custom Status"));
      const status = render(React.createElement(TeamMemberDetail, { number: new Intl.NumberFormat(language), member: { name: "Asha", leads: [{ _id: "2", leadStatus: "Won" }] } }));
      assert.ok(status.includes(catalog.leads.statuses.won));
      const translated = notificationText({ title: "Lead Status Changed", message: "Lead Original Customer status changed to Won." }, instance.t.bind(instance));
      assert.equal(translated.title, catalog.notificationText.titles.leadStatus);
      assert.ok(translated.message.includes("Original Customer"));
      assert.ok(translated.message.includes(catalog.leads.statuses.won));
      const rejected = notificationText({ title: "Quotation Rejected", message: "Quotation rejected: Original reason" }, instance.t.bind(instance));
      assert.ok(rejected.message.includes("Original reason"));
      assert.deepEqual(notificationText({ title: "Custom title", message: "Custom message" }, instance.t.bind(instance)), { title: "Custom title", message: "Custom message" });
      const performance = render(React.createElement(TeamPerformanceCard, { number: new Intl.NumberFormat(language), member: { name: "Asha", won: 1, total: 2, performance: 50 } }));
      assert.ok(performance.includes(catalog.dashboardUi.wonAssignedLabel));
    }
    assert.deepEqual(Object.keys(en.dashboardUi.chartLabels), Object.keys(zhCN.dashboardUi.chartLabels));
  } finally { await server.close(); }
});
