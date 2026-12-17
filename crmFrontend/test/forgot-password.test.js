import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import i18n from "i18next";
import { I18nextProvider } from "react-i18next";

test("login includes a forgot-password button without changing sign-in controls", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  try {
    const { default: Login, ForgotPasswordDialog } = await server.ssrLoadModule("/src/pages/Login.jsx");
    const instance = i18n.createInstance();
    await instance.init({ lng: "en", resources: { en: { translation: {} } } });
    const html = renderToStaticMarkup(React.createElement(I18nextProvider, { i18n: instance }, React.createElement(Login)));
    assert.match(html, /<button type="button"[^>]*>Forgot Password\?<\/button>/);
    assert.match(html, /type="email"/);
    assert.match(html, /type="password"/);
    assert.match(html, /type="submit"/);
    const dialog = renderToStaticMarkup(React.createElement(ForgotPasswordDialog, { email: "sales@example.com", setEmail() {}, onSubmit() {}, onClose() {} }));
    assert.match(dialog, /role="dialog"/);
    assert.match(dialog, /Please contact your Admin to reset your password\./);
    assert.match(dialog, /value="sales@example.com"/);
  } finally { await server.close(); }
});
