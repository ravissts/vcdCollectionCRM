import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";
import { readFile } from "node:fs/promises";

test("team dashboard retains My Leads and Team Performance without the Team Leads section", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Dashboard } = await server.ssrLoadModule("/src/pages/TeamLeaderDashboard.jsx");
    const instance = i18n.createInstance();
    const english = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    await instance.init({ lng: "en", resources: { en: { translation: english } } });
    const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(Dashboard, { onOpenLeads() {} })));
    assert.match(html, /My Leads/);
    assert.doesNotMatch(html, /Team Performance/);
    assert.doesNotMatch(html, /My Sales Team/);
    assert.doesNotMatch(html, /team-leads-title|Total Team Leads|Team lead status overview legend/);
  } finally { await server.close(); }
});

test("whole team member rows open details by mouse and keyboard", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { TeamMemberTable, TeamMemberDetail, teamLeadSummary, isValidTeamMember } = await server.ssrLoadModule("/src/pages/TeamLeaderDashboard.jsx");
    const leads = [{ _id: "l1", assignedSalesPerson: "a", customerName: "A customer", leadStatus: "Assigned" }, { _id: "l2", assignedSalesPerson: "a", leadStatus: "Won" }, { _id: "l3", assignedSalesPerson: "a", leadStatus: "Closed" }];
    assert.deepEqual(teamLeadSummary(leads), { Total: 3, Pending: 1, Won: 1, Lost: 0, Closed: 1 });
    const opened = [];
    let tree;
    function Capture() { tree = TeamMemberTable({ members: [{ _id: "a", name: "Asha" }], leads, onOpen: id => opened.push(id) }); return tree; }
    renderToStaticMarkup(React.createElement(Capture));
    const findRow = (node) => {
      if (Array.isArray(node)) return node.map(findRow).find(Boolean);
      if (!node || typeof node !== "object") return null;
      if (node.type === "tr" && node.props.onClick) return node;
      return findRow(node.props?.children);
    };
    const row = findRow(tree);
    assert.ok(row); assert.equal(row.props.tabIndex, 0);
    row.props.onClick();
    let prevented = false;
    row.props.onKeyDown({ key: "Enter", preventDefault() { prevented = true; } });
    assert.equal(prevented, true); assert.deepEqual(opened, ["a", "a"]);
    const detail = renderToStaticMarkup(React.createElement(TeamMemberDetail, { member: { name: "Asha", email: "asha@example.test", isActive: true, leads }, number: new Intl.NumberFormat("en") }));
    assert.match(detail, /asha@example.test/); assert.match(detail, /A customer/); assert.match(detail, /Assigned Leads/);
    assert.match(detail, />Pending</); assert.match(detail, />Closed</);
    assert.equal(isValidTeamMember({ _id: "a", leads }, "a"), true);
    assert.equal(isValidTeamMember({ _id: "a" }, "a"), false);
    assert.equal(isValidTeamMember({ _id: "b", leads }, "a"), false);
    const empty = renderToStaticMarkup(React.createElement(TeamMemberDetail, { member: { name: "Asha", leads: [] }, number: new Intl.NumberFormat("en") }));
    assert.match(empty, /No leads assigned\./);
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
