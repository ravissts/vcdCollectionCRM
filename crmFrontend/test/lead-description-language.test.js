import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";

test("requirement versions display in both directions, preserve legacy fallback, and submit explicit edits", async (t) => {
  const [en, zhCN] = await Promise.all(["en", "zh-CN"].map(async language => JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))));
  const i18n = createInstance();
  await i18n.init({ lng: "en", fallbackLng: "en", resources: { en: { translation: en }, "zh-CN": { translation: zhCN } } });
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Form } = await server.ssrLoadModule("/src/components/leads/LeadForm.jsx");
    const { default: View } = await server.ssrLoadModule("/src/components/leads/LeadView.jsx");
    const { leadRequirementDescription } = await server.ssrLoadModule("/src/components/leads/leadDisplay.js");
    const render = element => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, element));
    const lead = { _id: "lead", customerName: "Customer", requirementDescription: "原始内容", requirementDescriptionI18n: { sourceLanguage: "zh-CN", en: "English version", zhCN: "中文版本" } };
    for (const [language, expected] of [["en", "English version"], ["zh-CN", "中文版本"]]) {
      await i18n.changeLanguage(language);
      const view = render(React.createElement(View, { lead, user: { role: "Admin" }, onClose() {} }));
      assert.ok(view.includes(expected));
      assert.equal(leadRequirementDescription({ requirementDescription: "Original English", requirementDescriptionI18n: { zhCN: "中文翻译" } }, i18n), language === "en" ? "Original English" : "中文翻译");
      assert.equal(leadRequirementDescription({ requirementDescription: "Legacy original" }, i18n), "Legacy original");
    }
    const data = new FormData(); data.set("requirementDescription", lead.requirementDescription); data.set("requirementDescriptionEn", "Updated English"); data.set("requirementDescriptionZhCN", "中文版本"); data.set("requirementDescriptionSourceLanguage", "zh-CN");
    t.mock.method(globalThis, "FormData", function () { return data; });
    let tree, submitted;
    function Capture() { tree = Form({ initialData: lead, onSubmit: value => { submitted = value; } }); return tree; }
    render(React.createElement(Capture));
    const form = tree.props.children[0];
    form.props.onSubmit({ preventDefault() {}, currentTarget: {} });
    assert.equal(submitted.requirementDescription, "原始内容");
    assert.deepEqual(submitted.requirementDescriptionI18n, { en: "Updated English" });
  } finally { await server.close(); }
});
