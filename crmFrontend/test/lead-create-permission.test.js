import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";

test("Add Lead button follows create permission", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Header } = await server.ssrLoadModule("/src/components/leads/LeadsHeader.jsx");
    const i18n = createInstance(); await i18n.init({ lng: "en", resources: { en: { translation: { leads: { add: "Add Lead" } } } } });
    const render = canCreateLead => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, React.createElement(Header, { canCreateLead, onAddLead() {} })));
    assert.match(render(true), /Add Lead/);
    assert.doesNotMatch(render(false), /Add Lead/);
  } finally { await server.close(); }
});
