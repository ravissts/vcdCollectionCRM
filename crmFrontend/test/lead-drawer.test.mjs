import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";

let vite;
let LeadView;
let LeadRequirementsForm;
let display;
let en, ja;
const i18n = createInstance();
const lead = {
  _id: "lead-id",
  leadNumber: "LD-00001",
  customerName: "Fixture Customer",
  mobileNumber: "9000000001",
  projectType: "Residential fixture",
  estimatedProjectBudget: 250000,
  assignedSalesPerson: { _id: "assignee-id", name: "Assigned User" },
  leadStatus: "New",
  expectedStartDate: "2027-01-10",
  remarks: "Fixture note",
  requirements: { customerRequirements: "Fixture kitchen", numberOfRooms: 0 },
};

before(async () => {
  [en, ja] = await Promise.all(["en", "ja"].map(async (language) =>
    JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))
  ));
  await i18n.init({
    lng: "en",
    fallbackLng: "en",
    resources: { en: { translation: en }, ja: { translation: ja } },
  });
  vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    server: { middlewareMode: true, ws: false },
    appType: "custom",
  });
  ({ default: LeadView } = await vite.ssrLoadModule("/src/components/leads/LeadView.jsx"));
  ({ default: LeadRequirementsForm } = await vite.ssrLoadModule("/src/components/leads/LeadRequirementsForm.jsx"));
  display = await vite.ssrLoadModule("/src/components/leads/leadDisplay.js");
});

after(async () => vite?.close());

function translatedMarkup(component) {
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n }, component));
}

function render(role, id = "assignee-id") {
  return translatedMarkup(createElement(LeadView, {
    lead,
    user: { role, id },
    statuses: ["New"],
    onClose() {},
    onUpdate() { assert.fail("Rendering must not save"); },
    onUpdateRequirements() { assert.fail("Rendering must not save requirements"); },
  }));
}

const editableControls = /<(?:input|select|textarea|form)(?=[\s>])/;
const fieldNames = [
  "customerRequirements", "numberOfRooms", "areaSqFt", "kitchenRequirement",
  "wardrobeRequirement", "livingRoomRequirement", "bedroomRequirement",
  "furnitureRequirement", "customerBudget", "expectedCompletionDate",
  "falseCeiling", "flooring", "electricalWork", "civilWork", "modularKitchen",
  "interiorWorkRequirements", "siteVisitRequired", "otherCustomizations", "additionalNotes",
];
const panel = (markup, name) => markup.split(`id="lead-panel-${name}"`)[1].split('id="lead-panel-')[0];

for (const [role, id, editable] of [
  ["Admin", "other-id", true],
  ["Sales Executive", "assignee-id", true],
  ["Team Leader", "assignee-id", false],
  ["Sales Executive", "other-id", false],
]) {
  test(`${role} with viewer ID ${id} renders the correct Requirements permissions and an Activity tab`, () => {
    const markup = render(role, id);
    const requirements = panel(markup, "Requirements");
    assert.match(requirements, /Fixture kitchen/);
    if (editable) {
      assert.match(requirements, /<form id="lead-requirements-form"/);
      assert.deepEqual([...requirements.matchAll(/\bname="([^"]+)"/g)].map(match => match[1]), fieldNames);
      assert.match(requirements, /type="date"[^>]+min="1000-01-01"[^>]+max="9999-12-31"/);
      const rooms = requirements.match(/<input\b[^>]*\bname="numberOfRooms"[^>]*>/)?.[0];
      assert.ok(rooms);
      assert.match(rooms, /\bmin="0"/);
      assert.match(rooms, /\bvalue="0"/);
    } else {
      assert.match(requirements, />0<\/dd>/);
      assert.doesNotMatch(requirements, editableControls);
    }
    assert.match(markup, /role="tab"[^>]+aria-controls="lead-panel-Activity"/);
    assert.doesNotMatch(markup, /Save Requirements|Update Lead<\/button>/);
  });
}

for (const [role, id] of [
  ["Team Leader", "assignee-id"],
  ["Sales Executive", "different-id"],
]) {
  test(`${role} with viewer ID ${id} has no Overview edit controls`, () => {
    const markup = render(role, id);
    assert.doesNotMatch(panel(markup, "Overview"), editableControls);
    assert.doesNotMatch(markup, /UpdatedLead|Update Lead Information/);
    for (const value of [lead.customerName, lead.mobileNumber, lead.projectType, lead.remarks]) {
      assert.ok(markup.includes(value));
    }
    assert.match(markup, /2,50,000/);
  });
}

for (const [role, id] of [["Admin", "other-id"], ["Sales Executive", "assignee-id"]]) {
  test(`${role} edits status and assignee above Update Lead Information`, () => {
    const markup = render(role, id);
    const [readOnly, editSection] = panel(markup, "Overview").split("Update Lead Information");
    assert.deepEqual(
      [...readOnly.matchAll(/<select\b[^>]*\bname="([^"]+)"/g)].map(match => match[1]),
      ["leadStatus", "assignedSalesPerson"],
    );
    assert.match(markup, /Fixture Customer/);
    assert.match(readOnly, /9000000001/);
    assert.match(readOnly, /Residential fixture/);
    assert.match(readOnly, /2,50,000/);
    assert.deepEqual(
      [...editSection.matchAll(/<(?:input|select|textarea)\b[^>]*\bname="([^"]+)"/g)].map(match => match[1]),
      ["expectedStartDate", "remarks"],
    );
    assert.equal((markup.match(/>UpdatedLead<\/button>/g) || []).length, 1);
  });
}

test("Requirements form submits only changed values with the original numeric, date and checkbox handling", t => {
  const formData = new FormData();
  for (const name of fieldNames) {
    if (["falseCeiling", "flooring", "electricalWork", "civilWork", "modularKitchen"].includes(name)) continue;
    formData.set(name, "");
  }
  formData.set("customerRequirements", "  Fixture kitchen  ");
  formData.set("numberOfRooms", "0");
  formData.set("areaSqFt", "20.5");
  formData.set("siteVisitRequired", "true");
  formData.set("falseCeiling", "on");
  t.mock.method(globalThis, "FormData", function () { return formData; });

  let submitted, form;
  function CaptureForm() {
    form = LeadRequirementsForm({
      requirements: { ...lead.requirements, expectedCompletionDate: "2028-02-29T00:00:00.000Z" },
      onSave: changes => { submitted = changes; },
    });
    return form;
  }
  translatedMarkup(createElement(CaptureForm));
  form.props.onSubmit({ preventDefault() {}, currentTarget: {} });
  assert.deepEqual(submitted, {
    areaSqFt: 20.5, expectedCompletionDate: null, falseCeiling: true, siteVisitRequired: true,
  });
});

test("Japanese drawer localizes all requirements labels without changing values or permissions", async () => {
  await i18n.changeLanguage("ja");
  try {
    const markup = render("Admin");
    const requirements = panel(markup, "Requirements");
    for (const key of fieldNames) assert.ok(requirements.includes(ja.requirements.fields[key]), key);
    assert.deepEqual([...requirements.matchAll(/\bname="([^"]+)"/g)].map(match => match[1]), fieldNames);
    assert.ok(requirements.includes("Fixture kitchen"));
    assert.match(panel(markup, "Overview"), /value="New" selected=""/);
    assert.ok(markup.includes(ja.leads.statuses.new));
    assert.ok(markup.includes("Fixture Customer"));
    assert.ok(markup.includes("Residential fixture"));
    assert.doesNotMatch(panel(render("Team Leader"), "Requirements"), editableControls);
  } finally {
    await i18n.changeLanguage("en");
  }
});

test("catalogs match and lead display preserves custom values and calendar days", () => {
  const keys = (catalog, prefix = "") => Object.entries(catalog).flatMap(([key, value]) =>
    typeof value === "string" ? prefix + key : keys(value, prefix + key + ".")
  ).sort();
  assert.deepEqual(keys(en), keys(ja));
  const t = i18n.getFixedT("ja");
  assert.equal(display.leadValueLabel(t, "leadStatus", "follow-Up"), ja.leads.statuses.followup);
  assert.equal(display.leadValueLabel(t, "leadStatus", "Custom / Waiting"), "Custom / Waiting");
  assert.equal(display.leadValueLabel(t, "remarks", "New"), "New");
  assert.equal(display.leadDate("2028-02-29T00:00:00.000Z", "ja-JP"), "2028/2/29");
});
