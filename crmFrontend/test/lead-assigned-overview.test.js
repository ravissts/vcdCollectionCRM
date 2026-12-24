import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";

test("overview preserves Assigned value while showing the same label for every role", async () => {
  const [en, zhCN] = await Promise.all(["en", "zh-CN"].map(async language => JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))));
  const i18n = createInstance();
  await i18n.init({ lng: "en", fallbackLng: "en", resources: { en: { translation: en }, "zh-CN": { translation: zhCN } } });
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: View } = await server.ssrLoadModule("/src/components/leads/LeadView.jsx");
    const { TeamMemberDetail } = await server.ssrLoadModule("/src/pages/TeamLeaderDashboard.jsx");
    const lead = { _id: "lead", leadStatus: "Assigned", customerName: "Customer", assignedSalesPerson: { _id: "actor", name: "Assigned User" } };
    const render = element => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, element));
    for (const [language, catalog] of [["en", en], ["zh-CN", zhCN]]) {
      await i18n.changeLanguage(language);
      for (const [role, label] of [["Admin", catalog.leads.statuses.assigned], ["Sales Executive", catalog.leads.statuses.assigned], ["Team Leader", catalog.leads.statuses.assigned]]) {
        const html = render(React.createElement(View, { lead, user: { role, id: "actor" }, managementAccess: { updateStatus: true }, onClose() {} }));
        const overview = html.split('id="lead-panel-Overview"')[1].split('id="lead-panel-Requirements"')[0];
        assert.ok(overview.includes(`value="Assigned" disabled="" selected="">${label}</option>`), role);
      }
      const scoped = render(React.createElement(View, { lead, teamData: { followUps: [], activities: [], quotations: [] }, user: { role: "Team Leader", id: "leader" }, onClose() {} }));
      const overview = scoped.split('id="lead-panel-Overview"')[1].split('id="lead-panel-Requirements"')[0];
      assert.ok(overview.includes(catalog.leads.statuses.assigned));
      const member = render(React.createElement(TeamMemberDetail, { member: { name: "Member", leads: [lead] }, number: new Intl.NumberFormat(language) }));
      assert.ok(member.includes(`>${catalog.leads.statuses.assigned}</td>`));
    }
    assert.equal(lead.leadStatus, "Assigned");
  } finally { await server.close(); }
});
