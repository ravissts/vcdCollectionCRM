import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { readFile } from "node:fs/promises";

test("admin drawer shows current member, leader, assigned leads, exact counts and actions", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { MemberDrawerContent, memberLeadData } = await server.ssrLoadModule("/src/components/salesTeam/AdminMemberDrawer.jsx");
    const member = { _id: "one", name: "Asha", email: "asha@example.test", role: "Sales Executive", teamLeader: "leader", isActive: true };
    const leads = [{ _id: "a", leadNumber: "LD-1", customerName: "Customer", assignedSalesPerson: "one", leadStatus: "Won" }, { _id: "b", assignedSalesPerson: { _id: "one" }, leadStatus: "Pending" }, { _id: "c", assignedSalesPerson: "other", leadStatus: "Lost" }];
    const data = memberLeadData(leads, "one");
    assert.equal(data.assigned.length, 2); assert.deepEqual(data.counts, { Won: 1, Lost: 0, Pending: 1, Closed: 0 });
    const en = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const i18n = createInstance(); await i18n.init({ lng: "en", resources: { en: { translation: en } } });
    const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, React.createElement(MemberDrawerContent, { member, users: [{ _id: "leader", name: "Leader" }], leads, onView() {}, onEdit() {}, onDelete() {} })));
    for (const text of ["Asha", "asha@example.test", "Leader", "LD-1", "Customer", "Lead Performance", "View", "Edit", "Delete"]) assert.ok(html.includes(text), text);
    assert.ok(!html.includes("other"));
  } finally { await server.close(); }
});
