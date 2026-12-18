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
      assert.ok(input); assert.match(input, /pattern="\[0-9\]\{10\}"/); if (initialData) assert.match(input, /maxLength="10"/); else assert.doesNotMatch(input, /maxLength=/); assert.match(input, /inputMode="numeric"/);
      assert.match(html, /Mobile number must contain exactly 10 digits/);
    }
  } finally { await server.close(); }
});

test("duplicate messages remain visible when rendered through the lead error formatter", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { leadErrorLabel } = await server.ssrLoadModule("/src/components/leads/leadDisplay.js");
    const translate = (_key, options) => options?.defaultValue || "generic error";
    for (const message of ["Mobile number already exists", "Email address already exists"]) {
      assert.equal(leadErrorLabel(translate, { message, fallback: "leads.errors.save" }), message);
    }
  } finally { await server.close(); }
});


test("creation reports an overlong primary mobile as invalid", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { validateLeadCreation } = await server.ssrLoadModule("/src/components/leads/leadCreationValidation.js");
    const mobile = { name: "mobileNumber", value: "9876543210123", type: "tel", willValidate: true, validity: { valid: false, patternMismatch: true } };
    const errors = validateLeadCreation([mobile], [], (_key, options) => options?.defaultValue || "");
    assert.equal(mobile.value, "9876543210123");
    assert.match(errors[0].message, /exactly 10 digits/i);
  } finally { await server.close(); }
});
