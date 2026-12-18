import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFile } from "node:fs/promises";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";

test("lead follow-up form exposes separate fields and an editable status for saved follow-ups", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Form } = await server.ssrLoadModule("/src/components/followups/FollowUpForm.jsx");
    const lead = { _id: "lead", leadNumber: "LD-1", customerName: "Customer" };
    const en = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const i18n = createInstance(); await i18n.init({ lng: "en", resources: { en: { translation: en } } });
    const render = props => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, React.createElement(Form, props)));
    const create = render({ fixedLead: lead });
    for (const field of ["followUpDate", "followUpTime", "followUpType", "discussionNotes", "nextFollowUpDate", "status"]) assert.match(create, new RegExp(`name="${field}"`));
    assert.match(create, /New follow-ups start as Pending/);
    const edit = render({ fixedLead: lead, followUp: { _id: "f", leadId: lead, status: "Completed" } });
    assert.match(edit, /value="Completed" selected/);
    assert.doesNotMatch(edit, /New follow-ups start as Pending/);
  } finally { await server.close(); }
});
