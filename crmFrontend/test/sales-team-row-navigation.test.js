import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";
import { readFile } from "node:fs/promises";

function find(node, predicate) {
  if (Array.isArray(node)) return node.flatMap(item => find(item, predicate));
  if (!node || typeof node !== "object") return [];
  return [...(predicate(node) ? [node] : []), ...find(node.props?.children, predicate)];
}

test("Team Leader Sales Team rows open details while controls remain independent", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Table } = await server.ssrLoadModule("/src/components/salesTeam/SalesTeamTable.jsx");
    const member = { _id: "member", name: "Asha", role: "Sales Executive", isActive: true };
    const calls = [];
    const props = { users: [member], teamLeaderRowNavigation: true, onView: user => calls.push(`view:${user._id}`), onEdit: user => calls.push(`edit:${user._id}`), onDelete: user => calls.push(`delete:${user._id}`), onToggleStatus: user => calls.push(`status:${user._id}`) };
    let tree;
    function Capture({ input }) { tree = Table(input); return tree; }
    renderToStaticMarkup(React.createElement(Capture, { input: props }));
    const row = find(tree, item => item.type === "tr" && item.props.onClick)[0];
    assert.ok(row); assert.equal(row.props.tabIndex, 0);
    row.props.onClick();
    const focusedRow = {};
    for (const key of ["Enter", " "]) {
      let prevented = false;
      row.props.onKeyDown({ key, target: focusedRow, currentTarget: focusedRow, preventDefault() { prevented = true; } });
      assert.equal(prevented, true);
    }
    row.props.onKeyDown({ key: "Enter", target: {}, currentTarget: focusedRow, preventDefault() { throw new Error("control key should not navigate"); } });
    const controls = find(row, item => item.type === "button");
    for (const button of controls) {
      let stopped = false;
      button.props.onClick({ stopPropagation() { stopped = true; } });
      assert.equal(stopped, true);
    }
    const select = find(row, item => item.type === "select")[0];
    let stopped = false; select.props.onClick({ stopPropagation() { stopped = true; } });
    assert.equal(stopped, true); select.props.onChange();
    assert.deepEqual(calls, ["view:member", "view:member", "view:member", "view:member", "edit:member", "delete:member", "status:member"]);
    renderToStaticMarkup(React.createElement(Capture, { input: { ...props, teamLeaderRowNavigation: false } }));
    const adminRow = find(tree, item => item.type === "tr" && item.props.onClick);
    assert.equal(adminRow.length, 0);
    renderToStaticMarkup(React.createElement(Capture, { input: { ...props, teamLeaderRowNavigation: false, adminRowNavigation: true } }));
    const clickableAdminRow = find(tree, item => item.type === "tr" && item.props.onClick)[0];
    assert.ok(clickableAdminRow); assert.equal(clickableAdminRow.props.tabIndex, 0);
    clickableAdminRow.props.onClick(); assert.equal(calls.at(-1), "view:member");
  } finally { await server.close(); }
});

test("Team Leader member view loads a scoped detail and renders profile, status and counts", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: View } = await server.ssrLoadModule("/src/components/salesTeam/TeamLeaderMemberView.jsx");
    const { TeamMemberDetail } = await server.ssrLoadModule("/src/pages/TeamLeaderDashboard.jsx");
    const english = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const instance = i18n.createInstance(); await instance.init({ lng: "en", resources: { en: { translation: english } } });
    const loading = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(View, { user: { _id: "member" }, onClose() {} })));
    assert.match(loading, /Loading team member/);
    const detail = renderToStaticMarkup(React.createElement(TeamMemberDetail, { member: { name: "Asha", email: "asha@example.test", leads: [{ _id: "lead", customerName: "Customer", leadStatus: "Won" }] }, number: new Intl.NumberFormat("en") }));
    assert.match(detail, /asha@example.test/); assert.match(detail, /Customer/); assert.match(detail, />Won</); assert.match(detail, />Total</);
  } finally { await server.close(); }
});

test("assigned lead row opens by mouse or keyboard and scoped LeadView exposes read-only tabs", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { TeamMemberDetail } = await server.ssrLoadModule("/src/pages/TeamLeaderDashboard.jsx");
    const { default: LeadView } = await server.ssrLoadModule("/src/components/leads/LeadView.jsx");
    const lead = { _id: "lead", customerName: "Customer", assignedSalesPerson: "member", leadStatus: "Pending", requirements: {} };
    const opened = [];
    let tree;
    function Capture() { tree = TeamMemberDetail({ member: { name: "Asha", leads: [lead] }, number: new Intl.NumberFormat("en"), onOpenLead: id => opened.push(id) }); return tree; }
    renderToStaticMarkup(React.createElement(Capture));
    const row = find(tree, item => item.type === "tr" && item.props.onClick)[0];
    assert.ok(row); assert.equal(row.props.tabIndex, 0); row.props.onClick();
    const current = {}; let prevented = false;
    row.props.onKeyDown({ key: "Enter", target: current, currentTarget: current, preventDefault() { prevented = true; } });
    assert.equal(prevented, true); assert.deepEqual(opened, ["lead", "lead"]);
    const english = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const instance = i18n.createInstance(); await instance.init({ lng: "en", resources: { en: { translation: english } } });
    const teamData = { activities: [], followUps: [], quotations: [{ _id: "q", quotationId: "QT-1", approvalStatus: "Pending", totalEstimatedCost: 100 }] };
    const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(LeadView, { lead, teamData, user: { id: "leader", role: "Team Leader" }, managementAccess: { role: "Team Leader", viewActivity: true }, onClose() {} })));
    assert.match(html, /Back to assigned leads/); assert.doesNotMatch(html, /lead-panel-Follow-up/); assert.match(html, /lead-panel-Activity/); assert.match(html, /lead-panel-Quotations/); assert.match(html, /QT-1/);
    assert.doesNotMatch(html, /name="leadStatus"/);
  } finally { await server.close(); }
});
