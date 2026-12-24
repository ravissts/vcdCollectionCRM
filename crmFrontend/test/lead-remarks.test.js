import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";

test("both lead editors start with an empty remarks input despite saved remarks", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: LeadForm } = await server.ssrLoadModule("/src/components/leads/LeadForm.jsx");
    const { default: LeadView } = await server.ssrLoadModule("/src/components/leads/LeadView.jsx");
    const instance = i18n.createInstance(); await instance.init({ lng: "en", resources: { en: { translation: {} } } });
    const lead = { _id: "lead", customerName: "Customer", leadStatus: "Pending", remarks: "Previous note", assignedSalesPerson: "sales" };
    const render = (element) => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, element));
    const admin = render(React.createElement(LeadForm, { initialData: lead, user: { id: "admin", role: "Admin" } }));
    const sales = render(React.createElement(LeadView, { lead, user: { id: "sales", role: "Sales Executive" } }));
    for (const html of [admin, sales]) assert.match(html, /<textarea[^>]*name="remarks"[^>]*><\/textarea>/);
    assert.match(sales, /Previous note/);
  } finally { await server.close(); }
});
