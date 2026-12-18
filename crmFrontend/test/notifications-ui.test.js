import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFile } from "node:fs/promises";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";

test("notification bell and API actions use existing notification endpoints", async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" });
  const originalFetch = globalThis.fetch; const originalSession = globalThis.sessionStorage;
  const calls = [];
  try {
    globalThis.sessionStorage = { getItem: () => "test-token" };
    globalThis.fetch = async (url, options) => { calls.push({ url, options }); return { ok: true, json: async () => ({ success: true, data: [], unreadCount: 0 }) }; };
    const { default: Bell } = await server.ssrLoadModule("/src/components/dashboard/NotificationBell.jsx");
    const service = await server.ssrLoadModule("/src/services/notificationService.js");
    const en = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
    const i18n = createInstance(); await i18n.init({ lng: "en", resources: { en: { translation: en } } });
    assert.match(renderToStaticMarkup(React.createElement(I18nextProvider, { i18n }, React.createElement(Bell, { onOpenRecord() {} }))), /Notifications, 0 unread/);
    await service.getNotifications(true); await service.readNotification("123"); await service.readAllNotifications(); await service.deleteNotification("123");
    assert.deepEqual(calls.map(({ url, options }) => [url.replace(/^.*\/api/, ""), options.method || "GET"]), [["/notifications?unread=true", "GET"], ["/notifications/123/read", "PATCH"], ["/notifications/read-all", "PATCH"], ["/notifications/123", "DELETE"]]);
  } finally { globalThis.fetch = originalFetch; globalThis.sessionStorage = originalSession; await server.close(); }
});
