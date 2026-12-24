import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";
import { readFile } from "node:fs/promises";

test("employee management controls require permission while viewing remains available", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Header } = await server.ssrLoadModule("/src/components/salesTeam/SalesTeamHeader.jsx");
    const { default: Table } = await server.ssrLoadModule("/src/components/salesTeam/SalesTeamTable.jsx");
    const { default: View } = await server.ssrLoadModule("/src/components/salesTeam/SalesTeamView.jsx");
    const { MemberDrawerContent } = await server.ssrLoadModule("/src/components/salesTeam/AdminMemberDrawer.jsx");
    const english = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const instance = i18n.createInstance(); await instance.init({ lng: "en", resources: { en: { translation: english } } });
    const render = (component, props) => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(component, props)));
    const member = { _id: "member", name: "Member", role: "Sales Executive", isActive: true };
    const action = () => {};
    assert.doesNotMatch(render(Header, {}), /Add Team Member/);
    assert.match(render(Header, { onAddMember: action }), /Add Team Member/);
    const denied = render(Table, { users: [member], onView: action });
    assert.match(denied, />View</); assert.doesNotMatch(denied, />Edit<|>Delete</); assert.match(denied, /<select[^>]*\sdisabled=""/);
    const allowed = render(Table, { users: [member], onView: action, onEdit: action, onDelete: action, onToggleStatus: action });
    assert.match(allowed, />Edit</); assert.match(allowed, />Delete</); assert.doesNotMatch(allowed, /<select[^>]*\sdisabled=""/);
    assert.doesNotMatch(render(View, { user: member, onClose: action }), /Edit Member/);
    assert.match(render(View, { user: member, onClose: action, onEdit: action }), /Edit Member/);
    assert.doesNotMatch(render(MemberDrawerContent, { member, users: [], leads: [], onView: action }), />Edit<|>Delete</);
    assert.match(render(MemberDrawerContent, { member, users: [], leads: [], onView: action, onEdit: action, onDelete: action }), />Edit</);
  } finally { await server.close(); }
});
