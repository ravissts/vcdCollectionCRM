import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

test("site visit scheduling option requires permission while other follow-up types remain available", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Form } = await server.ssrLoadModule("/src/components/followups/FollowUpForm.jsx");
    const render = props => renderToStaticMarkup(React.createElement(Form, { fixedLead: { _id: "lead" }, ...props }));
    assert.match(render({ canScheduleSiteVisit: false }), /<option value="Site Visit" disabled=""/);
    assert.doesNotMatch(render({ canScheduleSiteVisit: false }), /<option value="Call" disabled=""/);
    assert.doesNotMatch(render({ canScheduleSiteVisit: true }), /<option value="Site Visit" disabled=""/);
    assert.doesNotMatch(render({ canScheduleSiteVisit: false, followUp: { followUpType: "Site Visit" } }), /<option value="Site Visit" disabled=""/);
  } finally { await server.close(); }
});
