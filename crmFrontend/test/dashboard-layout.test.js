import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";
import { readFile } from "node:fs/promises";

test("all roles use the viewport-bound shell, scrollable main and mobile navigation", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: DashboardLayout } = await server.ssrLoadModule("/src/components/dashboard/DashboardLayout.jsx");
    const english = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const instance = i18n.createInstance(); await instance.init({ lng: "en", resources: { en: { translation: english } } });
    for (const role of ["Admin", "Sales Executive", "Team Leader"]) {
      const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(DashboardLayout, { user: { id: "user", name: "User", role }, onLogout() {} })));
      assert.match(html, /class="flex h-dvh overflow-hidden/);
      assert.match(html, /<main class="[^"]*min-h-0[^\"]*overflow-auto/);
      assert.match(html, /aria-label="Open navigation"[^>]*aria-controls="dashboard-navigation"/);
      assert.match(html, /id="dashboard-navigation"[^>]*md:static[^>]*md:visible/);
      assert.doesNotMatch(html, /Lead Overview|My Lead Status Overview/, `${role} waits for verified permissions`);
    }
  } finally { await server.close(); }
});
