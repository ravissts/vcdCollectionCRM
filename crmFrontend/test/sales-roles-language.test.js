import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";

test("sales team and role labels switch languages without changing data or permission keys", async () => {
  const [en, zhCN] = await Promise.all(["en", "zh-CN"].map(async language => JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))));
  const i18n = createInstance();
  await i18n.init({ lng: "en", fallbackLng: "en", interpolation: { escapeValue: false }, resources: { en: { translation: en }, "zh-CN": { translation: zhCN } } });
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: TeamForm } = await server.ssrLoadModule("/src/components/salesTeam/SalesTeamForm.jsx");
    const { default: TeamTable } = await server.ssrLoadModule("/src/components/salesTeam/SalesTeamTable.jsx");
    const { default: TeamView } = await server.ssrLoadModule("/src/components/salesTeam/SalesTeamView.jsx");
    const { default: RoleForm, RoleDetails } = await server.ssrLoadModule("/src/components/roles/RoleForm.jsx");
    const { default: RoleActions } = await server.ssrLoadModule("/src/components/roles/RoleActions.jsx");
    const render = element => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, element));
    const user = { _id: "u", name: "Asha 原文", email: "a@example.test", mobile: "1234567890", role: "Sales Executive", isActive: true };
    const role = { _id: "r", name: "Custom role 原文", description: "Original description 原文", isActive: true, permissions: { "leads:create": true, "custom:read": true } };
    for (const [language, catalog] of [["en", en], ["zh-CN", zhCN], ["en", en]]) {
      await i18n.changeLanguage(language);
      const form = render(React.createElement(TeamForm, { initialData: user }));
      assert.ok(form.includes(catalog.teamUi["Leave blank to keep current password"]));
      assert.match(form, /value="Sales Executive" selected=""/);
      const table = render(React.createElement(TeamTable, { users: [user], teamLeaderRowNavigation: true }));
      assert.ok(table.includes(catalog.teamUi["All Team Members"]));
      assert.ok(table.includes("Asha 原文")); assert.ok(table.includes("a@example.test")); assert.ok(table.includes("1234567890"));
      assert.ok(render(React.createElement(TeamView, { user })).includes(catalog.teamUi["Team Member Details"]));
      const roleForm = render(React.createElement(RoleForm, { role }));
      assert.ok(roleForm.includes(catalog.roleUi.permissionLabels["leads:create"]));
      assert.match(roleForm, /name="leads:create"[^>]*checked/);
      assert.match(roleForm, /name="custom:read"[^>]*checked/);
      assert.ok(roleForm.includes("custom:read"));
      const detail = render(React.createElement(RoleDetails, { role }));
      assert.ok(detail.includes("Custom role 原文")); assert.ok(detail.includes("Original description 原文"));
      const systemRole = { ...role, name: "Team Leader", isSystem: true, description: "Oversees team leads, quotation reviews, and sales performance." };
      const systemDetail = render(React.createElement(RoleDetails, { role: systemRole }));
      assert.ok(systemDetail.includes(catalog.roles["Team Leader"]));
      assert.ok(systemDetail.includes(catalog.roleUi.systemDescriptions[systemRole.description]));
      const systemForm = render(React.createElement(RoleForm, { role: systemRole }));
      assert.ok(systemForm.includes(`value="${catalog.roles["Team Leader"]}"`));
      assert.ok(systemForm.includes(systemRole.description));
      for (const label of Object.values(catalog.roleUi.groups)) assert.ok(roleForm.includes(label), `Missing group ${label}`);
      for (const label of Object.values(catalog.roleUi.permissionLabels)) assert.ok(roleForm.includes(label), `Missing permission ${label}`);
      const actions = render(React.createElement(RoleActions, { role, open: true }));
      assert.ok(actions.includes(catalog.roleUi.Deactivate));
      assert.equal(i18n.t("teamUi.messages", { returnObjects: true })["Email already exists"], catalog.teamUi.messages["Email already exists"]);
      assert.equal(i18n.t("roleUi.messages", { returnObjects: true })["Role not found"], catalog.roleUi.messages["Role not found"]);
      assert.equal(i18n.t("roleUi.messages", { returnObjects: true })["Unable to verify account permissions"], catalog.roleUi.messages["Unable to verify account permissions"]);
    }
  } finally { await server.close(); }
});
