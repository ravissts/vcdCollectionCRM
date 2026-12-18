import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";

test("shared UI renders English and Chinese after switching languages", async () => {
  const [en, zhCN] = await Promise.all(["en", "zh-CN"].map(async language =>
    JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))
  ));
  const i18n = createInstance();
  await i18n.init({ lng: "en", fallbackLng: "en", resources: { en: { translation: en }, "zh-CN": { translation: zhCN } } });
  const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Login, ForgotPasswordDialog } = await server.ssrLoadModule("/src/pages/Login.jsx");
    const { default: Navbar } = await server.ssrLoadModule("/src/components/dashboard/Navbar.jsx");
    const { default: Sidebar } = await server.ssrLoadModule("/src/components/dashboard/Sidebar.jsx");
    const { default: DashboardLayout } = await server.ssrLoadModule("/src/components/dashboard/DashboardLayout.jsx");
    const render = element => renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, element));
    const user = { id: "user", name: "Sample", role: "Admin" };
    for (const [language, catalog] of [["en", en], ["zh-CN", zhCN], ["en", en]]) {
      await i18n.changeLanguage(language);
      const login = render(React.createElement(Login));
      assert.ok(login.includes(catalog.login.signIn));
      assert.ok(login.includes(catalog.login.forgotPassword));
      const dialog = render(React.createElement(ForgotPasswordDialog, { email: "a@example.com", status: "login.forgotSent" }));
      assert.ok(dialog.includes(catalog.login.forgotSent));
      const navbar = render(React.createElement(Navbar, { user: { ...user, role: "Team Leader" } }));
      assert.ok(navbar.includes(catalog.navbar.selectLanguage));
      assert.ok(navbar.includes(catalog.roles["Team Leader"]));
      const sidebar = render(React.createElement(Sidebar, { user }));
      assert.ok(sidebar.includes(catalog.navigation.rolePermissions.replace("&", "&amp;")));
      const layout = render(React.createElement(DashboardLayout, { user }));
      assert.ok(layout.includes(`aria-label="${catalog.navigation.openNavigation}"`));
      assert.ok(layout.includes(`aria-label="${catalog.navigation.closeNavigation}"`));
    }
  } finally { await server.close(); }
});
