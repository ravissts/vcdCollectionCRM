import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";

test("lead edit and delete actions are independently permission gated", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Table } = await server.ssrLoadModule("/src/components/leads/LeadsTable.jsx");
    const i18n = createInstance(); await i18n.init({ lng: "en", resources: { en: { translation: { common: { view: "VIEW_ACTION", edit: "EDIT_ACTION", delete: "DELETE_ACTION" } } } } });
    const lead = { _id: "one", customerName: "Customer" };
    const render = (edit, remove) => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, React.createElement(Table, { leads: [lead], onView() {}, onEdit() {}, onDelete() {}, canEditLead: () => edit, canDeleteLead: () => remove })));
    assert.doesNotMatch(render(false, false), /EDIT_ACTION|DELETE_ACTION/);
    assert.match(render(true, false), /EDIT_ACTION/); assert.doesNotMatch(render(true, false), /DELETE_ACTION/);
    assert.match(render(false, true), /DELETE_ACTION/); assert.doesNotMatch(render(false, true), /EDIT_ACTION/);
  } finally { await server.close(); }
});
