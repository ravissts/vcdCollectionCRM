import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

test("follow-up navigation and creation follow current permissions", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Sidebar } = await server.ssrLoadModule("/src/components/dashboard/Sidebar.jsx");
    const { default: LeadFollowUps } = await server.ssrLoadModule("/src/components/leads/LeadFollowUps.jsx");
    const user = { id: "sales", role: "Sales Executive" }, lead = { _id: "lead" };
    const nav = access => renderToStaticMarkup(React.createElement(Sidebar, { user, followUpAccess: access }));
    assert.doesNotMatch(nav({ view: false, create: false }), />Follow-ups</);
    assert.match(nav({ view: true }), />Follow-ups</);
    assert.match(nav({ create: true }), />Follow-ups</);
    const panel = access => renderToStaticMarkup(React.createElement(LeadFollowUps, { user, lead, canManage: true, access }));
    assert.doesNotMatch(panel({ view: true, create: false }), /<button/);
    assert.match(panel({ view: false, create: true }), /<button/);
    assert.doesNotMatch(panel({ view: false, create: true }), /role="status"/);
  } finally { await server.close(); }
});
