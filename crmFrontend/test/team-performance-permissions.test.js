import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

test("team performance sections appear only with permission and keep the same counts", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { TeamPerformanceSections } = await server.ssrLoadModule("/src/pages/TeamLeaderDashboard.jsx");
    const props = { team: { members: [{ _id: "a", name: "Asha" }], leads: [{ assignedSalesPerson: "a", leadStatus: "Won" }] }, performance: [{ id: "a", name: "Asha", won: 1, total: 1, performance: 100 }], number: new Intl.NumberFormat("en"), onOpen() {} };
    assert.equal(renderToStaticMarkup(React.createElement(TeamPerformanceSections, { ...props, canMonitor: false })), "");
    const html = renderToStaticMarkup(React.createElement(TeamPerformanceSections, { ...props, canMonitor: true }));
    assert.match(html, /Asha/); assert.match(html, /100\.0%/); assert.match(html, /1 \/ 1/);
  } finally { await server.close(); }
});
