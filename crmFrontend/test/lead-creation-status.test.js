import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";

test("lead creation hides manual status while editing retains it", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: LeadForm } = await server.ssrLoadModule("/src/components/leads/LeadForm.jsx");
    const instance = i18n.createInstance(); await instance.init({ lng: "en", resources: { en: { translation: {} } } });
    const render = (initialData) => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(LeadForm, { initialData })));
    assert.doesNotMatch(render(null), /name="leadStatus"/);
    assert.match(render({ leadStatus: "Won" }), /name="leadStatus"/);
  } finally { await server.close(); }
});
