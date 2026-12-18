import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";

test("material labels and validation switch languages while preserving data and units", async () => {
  const [en, zhCN] = await Promise.all(["en", "zh-CN"].map(async language => JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))));
  const i18n = createInstance();
  await i18n.init({ lng: "en", fallbackLng: "en", interpolation: { escapeValue: false }, resources: { en: { translation: en }, "zh-CN": { translation: zhCN } } });
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Materials } = await server.ssrLoadModule("/src/pages/Materials.jsx");
    const { default: Categories } = await server.ssrLoadModule("/src/pages/MaterialCategories.jsx");
    const { default: Form } = await server.ssrLoadModule("/src/components/materials/MaterialForm.jsx");
    const { default: Details } = await server.ssrLoadModule("/src/components/materials/MaterialDetailsModal.jsx");
    const { materialMessage, materialUnitLabel, localizeMaterialValidity } = await server.ssrLoadModule("/src/components/materials/materialUi.js");
    const render = element => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, element));
    const material = { materialName: "Original material 原文", materialCategory: "Original category", materialSubcategory: "Original subcategory", calculationMethod: "AREA", length: 10, width: 20, dimensionUnit: "Feet", unitOfMeasurement: "Sq.ft", purchasePrice: 2 };
    for (const [language, catalog] of [["en", en], ["zh-CN", zhCN], ["en", en]]) {
      await i18n.changeLanguage(language);
      const list = render(React.createElement(Materials, { user: { role: "Admin" } }));
      assert.ok(list.includes(catalog.materialUi.manageCategories));
      for (const [value, label] of Object.entries(catalog.materialUi.filterCategories)) {
        assert.ok(list.includes(`value="${value.replaceAll("&", "&amp;")}"`));
        assert.ok(list.includes(label.replaceAll("&", "&amp;")));
      }
      const categories = render(React.createElement(Categories, { user: { role: "Admin" } }));
      assert.ok(categories.includes(catalog.materialUi.categoriesTitle));
      assert.ok(categories.includes(catalog.materialUi.searchCategory));
      const form = render(React.createElement(Form, { material, embedded: true }));
      assert.ok(form.includes(catalog.materialUi.measurementConfiguration));
      assert.ok(form.includes(catalog.materialUi.billingUnits.squareFoot));
      assert.ok(form.includes("Original material 原文")); assert.ok(form.includes("Original category")); assert.ok(form.includes("Original subcategory"));
      assert.match(form, /value="AREA" selected=""/); assert.match(form, /value="Feet" selected=""/); assert.match(form, /value="Sq.ft" selected=""/);
      assert.ok(render(React.createElement(Details, { materialId: "1" })).includes(catalog.materials.detailsLoading));
      assert.equal(materialMessage(i18n.t.bind(i18n), "Category created successfully."), catalog.materialUi.messages["Category created successfully."]);
      assert.equal(materialMessage(i18n.t.bind(i18n), "Failed to fetch"), catalog.materialUi.messages["Failed to fetch"]);
      assert.equal(materialUnitLabel(i18n.t.bind(i18n), "Sq.ft"), catalog.materialUi.billingUnits.squareFoot);
      assert.equal(materialUnitLabel(i18n.t.bind(i18n), "Custom unit"), "Custom unit");
      assert.equal(materialMessage(i18n.t.bind(i18n), "Custom server text"), "Custom server text");
      let message = "";
      const field = { validity: { valueMissing: true }, setCustomValidity(value) { message = value; } };
      localizeMaterialValidity(field, i18n.t.bind(i18n));
      assert.equal(message, catalog.materialUi.validation.required);
    }
  } finally { await server.close(); }
});
