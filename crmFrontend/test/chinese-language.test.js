import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { categoryLabel } from "../src/components/materials/categoryLabel.js";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";

test("Chinese catalog switches language with English fallback and preserves category keys", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: i18n } = await server.ssrLoadModule("/src/i18n.js");
    await i18n.changeLanguage("zh-CN");
    assert.equal(i18n.t("common.save"), "保存");
    assert.equal(i18n.t("login.signIn"), "登录");
    assert.equal(i18n.t("materials.save"), "保存材料");
    assert.equal(i18n.t("leadForm.placeholders.customerName"), "请输入客户姓名");
    const category = { categoryName: "Wood", translations: { categoryName: { zhCN: "木材" } } };
    assert.equal(categoryLabel(category, "zh-CN"), "木材");
    assert.equal(categoryLabel(category, "en"), "Wood");
    assert.equal(categoryLabel({ categoryName: "Legacy" }, "zh-CN"), "Legacy");
    await i18n.changeLanguage("en");
  } finally { await server.close(); }
});

test("lead form and requirements show Chinese labels without changing stored choices", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: i18n } = await server.ssrLoadModule("/src/i18n.js");
    const { default: LeadForm } = await server.ssrLoadModule("/src/components/leads/LeadForm.jsx");
    const { default: Requirements } = await server.ssrLoadModule("/src/components/leads/LeadRequirementsForm.jsx");
    await i18n.changeLanguage("zh-CN");
    const wrap = element => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, element));
    const form = wrap(React.createElement(LeadForm, {}));
    assert.match(form, /住宅室内设计/);
    assert.match(form, /value="Residential Interior Design"/);
    const requirements = wrap(React.createElement(Requirements, { lead: { projectType: "Residential Interior Design", requirements: {} } }));
    assert.match(requirements, /物业名称/); assert.match(requirements, /现场地址/); assert.match(requirements, /主卧室/);
    assert.match(requirements, /value="Full Interior"/); assert.match(requirements, /全屋室内设计/);
    await i18n.changeLanguage("en");
    const english = wrap(React.createElement(LeadForm, {}));
    assert.match(english, /Residential Interior Design/);
  } finally { await server.close(); }
});
