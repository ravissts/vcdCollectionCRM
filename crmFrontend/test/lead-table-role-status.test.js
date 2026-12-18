import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";

test("team-member tables display Assigned as New in both languages", async () => {
  const [en, zhCN] = await Promise.all(["en", "zh-CN"].map(async language => JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))));
  const i18n = createInstance();
  await i18n.init({ lng: "en", fallbackLng: "en", resources: { en: { translation: en }, "zh-CN": { translation: zhCN } } });
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Table } = await server.ssrLoadModule("/src/components/leads/LeadsTable.jsx");
    const leads = ["Assigned", "New", "Won", "Custom Status"].map((leadStatus, index) => ({ _id: String(index), customerName: `Customer ${index}`, leadStatus }));
    const renderStatuses = props => {
      const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, React.createElement(Table, { leads, ...props })));
      return [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].slice(1).map(([, row]) => [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)][6][1]);
    };
    for (const [language, catalog] of [["en", en], ["zh-CN", zhCN]]) {
      await i18n.changeLanguage(language);
      const expected = [catalog.leads.statuses.assigned, catalog.leads.statuses.new, catalog.leads.statuses.won, "Custom Status"];
      assert.deepEqual(renderStatuses({}), expected);
      assert.deepEqual(renderStatuses({ isSalesExecutive: true }), [catalog.leads.statuses.new, ...expected.slice(1)]);
      assert.deepEqual(renderStatuses({ isTeamMember: true }), [catalog.leads.statuses.new, ...expected.slice(1)]);
    }
    assert.deepEqual(leads.map(lead => lead.leadStatus), ["Assigned", "New", "Won", "Custom Status"]);
  } finally { await server.close(); }
});
