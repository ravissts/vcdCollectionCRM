import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

function find(node, predicate) {
  if (Array.isArray(node)) return node.flatMap(item => find(item, predicate));
  if (!node || typeof node !== "object") return [];
  return [...(predicate(node) ? [node] : []), ...find(node.props?.children, predicate)];
}

test("Team Leader and Sales Executive dashboard URLs and sidebar actions obey current permission", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { dashboardUrlPage, permittedViewPage } = await server.ssrLoadModule("/src/components/dashboard/DashboardLayout.jsx");
    const { default: Sidebar } = await server.ssrLoadModule("/src/components/dashboard/Sidebar.jsx");
    for (const role of ["Team Leader", "Sales Executive"]) {
      assert.equal(dashboardUrlPage("/dashboard", role), "Dashboard");
      assert.equal(dashboardUrlPage("/dashboard/", role), "Dashboard");
      assert.equal(permittedViewPage("Dashboard", { dashboard: true }), "Dashboard");
      assert.equal(permittedViewPage("Dashboard", { dashboard: false }), "Leads");
      let tree; const navigated = [];
      function Capture({ access }) { tree = Sidebar({ user: { role }, viewAccess: access, onNavigate: page => navigated.push(page) }); return tree; }
      renderToStaticMarkup(React.createElement(Capture, { access: { role, dashboard: true } }));
      const dashboardButton = find(tree, item => item.type === "button" && find(item, child => child.type === "span" && typeof child.props.children === "string" && /dashboard/i.test(child.props.children)).length)[0];
      assert.ok(dashboardButton, `${role} has an enabled dashboard action`);
      assert.notEqual(dashboardButton.props.disabled, true); dashboardButton.props.onClick();
      assert.deepEqual(navigated, ["Dashboard"]);
      renderToStaticMarkup(React.createElement(Capture, { access: { role, dashboard: false } }));
      assert.equal(find(tree, item => item.type === "button" && find(item, child => child.type === "span" && typeof child.props.children === "string" && /dashboard/i.test(child.props.children)).length).length, 0);
    }
    assert.equal(dashboardUrlPage("/dashboard", "Admin"), null);
  } finally { await server.close(); }
});
