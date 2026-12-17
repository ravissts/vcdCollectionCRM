import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";

test("create and edit lead fields expose the ten-digit requirement", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Form } = await server.ssrLoadModule("/src/components/leads/LeadForm.jsx");
    const instance = i18n.createInstance(); await instance.init({ lng: "en", resources: { en: { translation: {} } } });
    for (const initialData of [undefined, { _id: "id", mobileNumber: "9876543210" }]) {
      const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(Form, { initialData })));
      const input = html.match(/<input[^>]*name="mobileNumber"[^>]*>/)?.[0];
      assert.ok(input); assert.match(input, /pattern="\[0-9\]\{10\}"/); assert.match(input, /maxLength="10"/); assert.match(input, /inputMode="numeric"/);
      assert.match(html, /Mobile number must contain exactly 10 digits/);
    }
  } finally { await server.close(); }
});
