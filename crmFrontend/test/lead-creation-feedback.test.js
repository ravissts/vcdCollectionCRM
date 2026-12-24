import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";

const translate = (key, options = {}) => options.defaultValue || ({ "leads.fields.customerName": "Customer name", "leads.fields.mobileNumber": "Mobile number", "leads.fields.emailAddress": "Email address" }[key] || key);
const field = (name, value, validity, type = "text") => ({ name, value, type, validity, willValidate: true });

test("creation validation reports every invalid and duplicate field in form order", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { validateLeadCreation, focusFirstLeadError } = await server.ssrLoadModule("/src/components/leads/leadCreationValidation.js");
    const fields = [field("customerName", "  ", { valid: true }), field("mobileNumber", "123", { valid: false, patternMismatch: true }, "tel"), field("emailAddress", "bad", { valid: false, typeMismatch: true }, "email")];
    const errors = validateLeadCreation(fields, [], translate);
    assert.deepEqual(errors.map(error => error.field), ["customerName", "mobileNumber", "emailAddress"]);
    assert.match(errors[0].message, /required/i); assert.match(errors[1].message, /10 or 11 digits/); assert.match(errors[2].message, /valid email/i);
    const duplicates = validateLeadCreation([field("customerName", "Name", { valid: true }), field("mobileNumber", "9000000001", { valid: true }, "tel"), field("emailAddress", "PERSON@example.com", { valid: true }, "email")], [{ mobileNumber: "9000000001", emailAddress: "person@example.com" }], translate);
    assert.deepEqual(duplicates.map(error => error.field), ["mobileNumber", "emailAddress"]);
    const actions = [];
    const element = { scrollIntoView: options => actions.push(["scroll", options.block]), focus: options => actions.push(["focus", options.preventScroll]) };
    focusFirstLeadError({ elements: { namedItem: name => name === "customerName" ? element : null } }, errors);
    assert.deepEqual(actions, [["scroll", "center"], ["focus", true]]);
    assert.deepEqual(validateLeadCreation([field("customerName", "Name", { valid: true }), field("mobileNumber", "9000000002", { valid: true }, "tel")], [], translate), []);
  } finally { await server.close(); }
});

test("creation is compact and uses summary validation while editing retains native validation", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Form } = await server.ssrLoadModule("/src/components/leads/LeadForm.jsx");
    const instance = i18n.createInstance(); await instance.init({ lng: "en", resources: { en: { translation: {} } } });
    const render = initialData => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(Form, { initialData })));
    const creation = render(undefined); const edit = render({ _id: "lead" });
    assert.match(creation, /<form[^>]*noValidate/); assert.doesNotMatch(edit, /<form[^>]*noValidate/);
    assert.match(creation, /space-y-4/); assert.match(edit, /space-y-7/);
    for (const name of ["customerName", "mobileNumber", "emailAddress", "requirementDescription", "remarks"]) assert.match(creation, new RegExp(`name="${name}"`));
    for (const name of ["requirementDescriptionEn", "requirementDescriptionZhCN", "requirementDescriptionSourceLanguage"]) {
      assert.doesNotMatch(creation, new RegExp(`name="${name}"`));
      assert.match(edit, new RegExp(`name="${name}"`));
    }
  } finally { await server.close(); }
});


test("lead email is optional, trimmed, and rejects malformed addresses", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { validateLeadCreation } = await server.ssrLoadModule("/src/components/leads/leadCreationValidation.js");
    for (const value of ["abc", "abc@test", "abc@.com", "abc@test..com", ".abc@test.com"]) {
      const errors = validateLeadCreation([field("emailAddress", value, { valid: true }, "email")], [], translate);
      assert.equal(errors.length, 1); assert.match(errors[0].message, /valid email/i);
    }
    for (const value of ["", "   ", "  Person+tag@Example.com  "]) {
      assert.deepEqual(validateLeadCreation([field("emailAddress", value, { valid: true }, "email")], [], translate), []);
    }
  } finally { await server.close(); }
});


test("alternate mobile is optional and requires 10 or 11 digits without truncation", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { validateLeadCreation } = await server.ssrLoadModule("/src/components/leads/leadCreationValidation.js");
    for (const value of ["123456789", "123456789012", "123456789a", "12345-7890", " "]) {
      const errors = validateLeadCreation([field("alternateContactNumber", value, { valid: true }, "tel")], [], translate);
      assert.equal(errors.length, 1); assert.match(errors[0].message, /alternate mobile.*10 or 11 digits/i);
    }
    for (const value of ["", "9876543210", "09876543210"]) assert.deepEqual(validateLeadCreation([field("alternateContactNumber", value, { valid: true }, "tel")], [], translate), []);
  } finally { await server.close(); }
});
