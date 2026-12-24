import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";
import { readFile } from "node:fs/promises";

test("Admin edit form includes follow-ups; Team Leader follow-up view has no write controls", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: LeadForm } = await server.ssrLoadModule("/src/components/leads/LeadForm.jsx");
    const { default: LeadFollowUps } = await server.ssrLoadModule("/src/components/leads/LeadFollowUps.jsx");
    const en = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const instance = i18n.createInstance(); await instance.init({ lng: "en", resources: { en: { translation: en } } });
    const lead = { _id: "lead-1", leadStatus: "New", customerName: "Test" };
    const render = (element) => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, element));
    const user = { role: "Admin", id: "admin" };
    const followUpAccess = { role: "Admin", view: true, create: true, update: true };
    const edit = (access) => render(React.createElement(LeadForm, { initialData: lead, user, followUpAccess: access }));
    const admin = edit(followUpAccess);
    assert.match(admin, /Add Follow-up/);
    for (const access of [undefined, { ...followUpAccess, create: false }, { ...followUpAccess, role: "Team Leader" }]) {
      assert.doesNotMatch(edit(access), /Add Follow-up/);
    }
    const create = render(React.createElement(LeadForm, { user, followUpAccess }));
    assert.doesNotMatch(create, /Add Follow-up/);
    const leader = render(React.createElement(LeadFollowUps, { lead, user: { role: "Team Leader", id: "leader" }, canManage: false }));
    assert.doesNotMatch(leader, /Add Follow-up|Edit Follow-up/);
  } finally { await server.close(); }
});
