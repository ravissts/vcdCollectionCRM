import { test } from "node:test";
import assert from "node:assert/strict";
import { duplicateMemberMessage } from "../src/components/salesTeam/memberDuplicateValidation.js";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFile } from "node:fs/promises";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";

test("duplicates normalize email and mobile while excluding the edited member", () => {
  const users = [{ _id: "one", email: "Person@Example.com", mobile: "98765-43210" }, { _id: "two", email: "other@example.com" }];
  assert.match(duplicateMemberMessage(users, { email: " person@example.COM " }), /email.*exists/i);
  assert.match(duplicateMemberMessage(users, { mobile: "98765 43210" }), /mobile.*exists/i);
  assert.equal(duplicateMemberMessage(users, { email: "Person@Example.com", mobile: "9876543210" }, "one"), "");
  assert.match(duplicateMemberMessage(users, { email: "OTHER@example.com" }, "one"), /email.*exists/i);
});

test("edit displays an optional password field and create requires it", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Form } = await server.ssrLoadModule("/src/components/salesTeam/SalesTeamForm.jsx");
    const en = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const i18n = createInstance(); await i18n.init({ lng: "en", resources: { en: { translation: en } } });
    const render = props => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, React.createElement(Form, props)));
    const edit = render({ initialData: { _id: "one" } });
    const create = render({});
    assert.match(edit, /Leave blank to keep current password/);
    assert.doesNotMatch(edit.match(/<input[^>]*name="password"[^>]*>/)[0], /required/);
    assert.match(create.match(/<input[^>]*name="password"[^>]*>/)[0], /required/);
    const mobile = create.match(/<input[^>]*name="mobile"[^>]*>/)[0];
    assert.match(mobile, /pattern="\[0-9\]\{10,11\}"/);
    assert.match(mobile, /inputMode="numeric"/);
    assert.match(create.match(/<input[^>]*name="email"[^>]*>/)[0], /type="email"/);
  } finally { await server.close(); }
});
