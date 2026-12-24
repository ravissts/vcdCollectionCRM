import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("saved preferences fall back safely and both supported languages remain selectable", () => {
  const script = `
    import { createServer } from "vite";
    const values = new Map([["language", process.argv[1]], ["token", "existing-session"]]);
    globalThis.localStorage = {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
    };
    const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "silent" });
    try {
      const { default: i18n } = await server.ssrLoadModule("/src/i18n.js");
      const initial = { language: i18n.resolvedLanguage, saved: values.get("language"), token: values.get("token") };
      await i18n.changeLanguage("zh-CN");
      const chinese = { language: i18n.resolvedLanguage, saved: values.get("language") };
      await i18n.changeLanguage("en");
      console.log(JSON.stringify({ initial, chinese, english: { language: i18n.resolvedLanguage, saved: values.get("language") }, supported: i18n.options.supportedLngs.filter(x => x !== "cimode") }));
    } finally { await server.close(); }
  `;
  for (const [saved, expected] of [["ja", "en"], ["en", "en"], ["zh-CN", "zh-CN"]]) {
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script, saved], { cwd: new URL("..", import.meta.url), encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const state = JSON.parse(result.stdout.trim());
    assert.deepEqual(state.initial, { language: expected, saved: expected, token: "existing-session" });
    assert.deepEqual(state.chinese, { language: "zh-CN", saved: "zh-CN" });
    assert.deepEqual(state.english, { language: "en", saved: "en" });
    assert.deepEqual(state.supported, ["en", "zh-CN"]);
  }
});

test("login and navbar offer only English and Simplified Chinese", async () => {
  for (const path of ["../src/pages/Login.jsx", "../src/components/dashboard/Navbar.jsx"]) {
    const source = await readFile(new URL(path, import.meta.url), "utf8");
    const languageHandler = source.indexOf("i18n.changeLanguage");
    assert.notEqual(languageHandler, -1);
    const selector = source.slice(source.lastIndexOf("<select", languageHandler), source.indexOf("</select>", languageHandler));
    const options = [...selector.matchAll(/<option\s+value="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(options, ["en", "zh-CN"]);
  }
});
