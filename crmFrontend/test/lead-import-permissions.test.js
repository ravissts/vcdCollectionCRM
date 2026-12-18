import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

test("import UI and navigation depend on permission for all roles", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Sidebar } = await server.ssrLoadModule("/src/components/dashboard/Sidebar.jsx");
    const { default: ImportLeads } = await server.ssrLoadModule("/src/pages/ImportLeads.jsx");
    for (const role of ["Admin", "Team Leader", "Sales Executive"]) {
      const render = canImport => renderToStaticMarkup(React.createElement(Sidebar, { user: { role }, canImport }));
      assert.doesNotMatch(render(false), />Import Leads</);
      assert.match(render(true), />Import Leads</);
    }
    const denied = renderToStaticMarkup(React.createElement(ImportLeads, { canImport: false }));
    const allowed = renderToStaticMarkup(React.createElement(ImportLeads, { canImport: true }));
    assert.doesNotMatch(denied, /type="file"/);
    assert.match(allowed, /type="file"/);
    assert.match(allowed, /import-history-title/);
  } finally { await server.close(); }
});
