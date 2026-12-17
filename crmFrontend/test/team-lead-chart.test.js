import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";

test("team dashboard retains My Leads and Team Performance without the Team Leads section", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Dashboard } = await server.ssrLoadModule("/src/pages/TeamLeaderDashboard.jsx");
    const instance = i18n.createInstance();
    await instance.init({ lng: "en", resources: { en: { translation: {} } } });
    const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(Dashboard, { onOpenLeads() {} })));
    assert.match(html, /My Leads/);
    assert.match(html, /Team Performance/);
    assert.doesNotMatch(html, /team-leads-title|Total Team Leads|Team lead status overview legend/);
  } finally { await server.close(); }
});


test("performance cards display each member's win percentage and counts, including zero leads", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { TeamPerformanceCard } = await server.ssrLoadModule("/src/pages/TeamLeaderDashboard.jsx");
    const number = new Intl.NumberFormat("en");
    const html = renderToStaticMarkup(React.createElement(TeamPerformanceCard, { number, member: { name: "Asha", won: 2, total: 4, performance: 50 } }));
    assert.match(html, /Asha/); assert.match(html, /50\.0%/);
    assert.match(html, /Won Leads \/ Total Assigned Leads: 2 \/ 4/); assert.match(html, /width:50%/);
    const empty = renderToStaticMarkup(React.createElement(TeamPerformanceCard, { number, member: { name: "Ravi", won: 0, total: 0, performance: 0 } }));
    assert.match(empty, /0\.0%/); assert.match(empty, /Won Leads \/ Total Assigned Leads: 0 \/ 0/); assert.match(empty, /width:0%/);
  } finally { await server.close(); }
});
