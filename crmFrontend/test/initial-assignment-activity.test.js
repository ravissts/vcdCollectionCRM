import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

test("only an assignment at creation omits the false unassigned transition", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { ActivityChangeValue } = await server.ssrLoadModule("/src/components/leads/LeadView.jsx");
    const render = (activity, oldValue, newValue, field = "assignedSalesPerson") => renderToStaticMarkup(React.createElement(ActivityChangeValue, { activity, field, oldValue, newValue, t: (key, options) => options?.defaultValue || key, locale: "en-IN" }));
    const initial = { action: "LEAD_ASSIGNED", description: "Lead assigned at creation" };
    assert.equal(render(initial, "Unassigned", "Ravi Singh"), "Ravi Singh");
    assert.equal(render(initial, null, "Ravi Singh"), "Ravi Singh");
    assert.equal(render({ action: "LEAD_ASSIGNED", description: "Lead assigned to a different team member" }, "Unassigned", "Ravi Singh"), "Unassigned → Ravi Singh");
    assert.equal(render({ action: "LEAD_ASSIGNED", description: "Lead assigned to a different team member" }, "Ravi Singh", "Asha"), "Ravi Singh → Asha");
    assert.equal(render(initial, "Previous", "Ravi Singh"), "Previous → Ravi Singh");
    assert.equal(render(initial, "New", "Assigned", "otherField"), "New → Assigned");
  } finally { await server.close(); }
});
