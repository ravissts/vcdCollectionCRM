import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createInstance } from "i18next";
import { activityTitle, activityDescription } from "../src/components/leads/activityTranslations.js";

test("known activity actions and descriptions have matching English and Chinese catalog entries", async () => {
  const en = JSON.parse(await readFile(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));
  const zh = JSON.parse(await readFile(new URL("../src/locales/zh-CN/translation.json", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(en.activity.actions).sort(), Object.keys(zh.activity.actions).sort());
  assert.deepEqual(Object.keys(en.activity.descriptions).sort(), Object.keys(zh.activity.descriptions).sort());
  const model = await readFile(new URL("../../crmBackend/src/models/LeadActivity.js", import.meta.url), "utf8");
  const actionEnum = model.split("action:")[1].split("required: true")[0];
  for (const [, action] of actionEnum.matchAll(/"([A-Z_]+)"/g)) for (const catalog of [en, zh]) assert.ok(catalog.activity.actions[action], action);
  const i18n = createInstance(); await i18n.init({ lng: "en", fallbackLng: "en", interpolation: { escapeValue: false }, resources: { en: { translation: en }, "zh-CN": { translation: zh } } });
  for (const language of ["en", "zh-CN"]) {
    await i18n.changeLanguage(language); const t = i18n.t.bind(i18n);
    for (const action of Object.keys(en.activity.actions)) assert.notEqual(activityTitle({ action }, t), `activity.actions.${action}`);
    assert.equal(activityTitle({ action: "LEAD_UPDATED", changes: [{ field: "leadStatus" }] }, t), t("activity.actions.LEAD_STATUS_UPDATED"));
    assert.equal(activityTitle({ action: "LEAD_UPDATED", changes: [{ field: "requirements.areaSqFt" }] }, t), t("activity.actions.REQUIREMENT_UPDATED"));
    const notes = "Keep  原文 <kitchen> & new\nline";
    for (const activity of [{ action: "FOLLOW_UP_CREATED", description: `Call follow-up created. ${notes}` }, { action: "CUSTOMER_CONTACTED", description: `Customer contacted through Email. ${notes}` }]) assert.ok(activityDescription(activity, t).includes(notes));
    const custom = "User-entered notes: 不变 & <raw>";
    assert.equal(activityDescription({ action: "LEAD_UPDATED", description: custom }, t), custom);
    assert.equal(activityTitle({ action: "CUSTOM_ACTION" }, t), "CUSTOM_ACTION");
    assert.equal(activityDescription({ action: "CUSTOM_ACTION", description: "Lead created successfully" }, t), "Lead created successfully");
    assert.equal(activityDescription({ action: "LEAD_CREATED", description: "Lead created successfully" }, t), t("activity.descriptions.created"));
    assert.notEqual(activityDescription({ action: "FOLLOW_UP_COMPLETED", description: "Call follow-up marked as completed" }, t), "activity.descriptions.followUpCompleted");
  }
  await i18n.changeLanguage("zh-CN");
  assert.match(activityDescription({ action: "FOLLOW_UP_CREATED", description: "Call follow-up created. 原文" }, i18n.t.bind(i18n)), /已创建.*原文/);
});
