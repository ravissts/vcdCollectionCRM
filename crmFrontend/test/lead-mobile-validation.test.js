import { guardMobileInput } from "../src/components/mobileInput.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";

test("create and edit lead fields expose the 10 or 11 digit requirement", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Form } = await server.ssrLoadModule("/src/components/leads/LeadForm.jsx");
    const instance = i18n.createInstance(); await instance.init({ lng: "en", resources: { en: { translation: {} } } });
    for (const initialData of [undefined, { _id: "id", mobileNumber: "9876543210" }]) {
      const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(Form, { initialData })));
      const input = html.match(/<input[^>]*name="mobileNumber"[^>]*>/)?.[0];
      assert.ok(input); assert.match(input, /pattern="\[0-9\]\{10,11\}"/); assert.match(input, /maxLength="11"/); assert.match(input, /inputMode="numeric"/);
      assert.match(html, /Mobile number must contain 10 or 11 digits/);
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
    assert.match(errors[0].message, /10 or 11 digits/i);
  } finally { await server.close(); }
});

test("mobile input rejects invalid insertions before truncation and allows selection replacement", () => {
  const field = { value: "01234567890", selectionStart: 0, selectionEnd: 11,
    setCustomValidity(message) { this.message = message; },
    reportValidity() { assert.equal(this.message, "Invalid number"); } };
  for (const text of ["123456789012", "1234567890 ", "+1234567890", "a", "01234567890"]) {
    let blocked = false;
    guardMobileInput({ currentTarget: field, clipboardData: { getData: () => text }, preventDefault() { blocked = true; } }, "Invalid number");
    assert.equal(blocked, text !== "01234567890");
  }
  field.selectionStart = 11;
  let blocked = false;
  guardMobileInput({ currentTarget: field, data: "2", preventDefault() { blocked = true; } }, "Invalid number");
  assert.ok(blocked);
});
