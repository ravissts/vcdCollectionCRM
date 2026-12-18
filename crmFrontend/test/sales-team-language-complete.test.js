import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";

test("Sales Team form, role and status labels, validation and protection messages support both languages", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Form } = await server.ssrLoadModule("/src/components/salesTeam/SalesTeamForm.jsx");
    const en = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const zh = JSON.parse(await readFile(new URL("../src/locales/zh-CN/translation.json", import.meta.url), "utf8"));
    const instance = createInstance(); await instance.init({ lng: "en", resources: { en: { translation: en }, "zh-CN": { translation: zh } } });
    const render = () => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(Form, { onSubmit() {}, onCancel() {} })));
    assert.match(render(), /Employee Name/); assert.match(render(), />Admin</); assert.match(render(), />Active</);
    await instance.changeLanguage("zh-CN"); const html = render();
    assert.match(html, /员工姓名/); assert.match(html, /管理员/); assert.match(html, /启用/);
    for (const value of Object.values(zh.teamUi.drawer)) assert.doesNotMatch(value, /\?{2,}/);
    for (const value of Object.values(zh.teamUi.validation)) assert.doesNotMatch(value, /\?{2,}/);
    for (const key of ["Only an Admin can assign the Admin role.", "Only an Admin can modify an Admin account.", "You cannot deactivate your own account.", "Mobile number must contain exactly 10 digits."]) {
      assert.ok(en.teamUi.messages[key]); assert.match(zh.teamUi.messages[key], /[\u3400-\u9fff]/);
    }
  } finally { await server.close(); }
});
