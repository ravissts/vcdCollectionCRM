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
let LeadForm;
let LeadRequirementsForm;
let display;
let en, zhCN;
const i18n = createInstance();
const lead = {
  _id: "lead-id",
  leadNumber: "LD-00001",
  customerName: "Fixture Customer",
  mobileNumber: "9000000001",
  projectType: "Residential fixture",
  propertyType: "Office",
  estimatedProjectBudget: 250000,
  assignedSalesPerson: { _id: "assignee-id", name: "Assigned User" },
  leadStatus: "New",
  expectedStartDate: "2027-01-10",
  remarks: "Fixture note",
  requirements: { customerRequirements: "Fixture kitchen", numberOfRooms: 0 },
};

before(async () => {
  [en, zhCN] = await Promise.all(["en", "zh-CN"].map(async (language) =>
    JSON.parse(await readFile(new URL(`../src/locales/${language}/translation.json`, import.meta.url), "utf8"))
  ));
  await i18n.init({
    lng: "en",
    fallbackLng: "en",
    resources: { en: { translation: en }, "zh-CN": { translation: zhCN } },
  });
  vite = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    server: { middlewareMode: true, ws: false },
    appType: "custom",
  });
  ({ default: LeadView } = await vite.ssrLoadModule("/src/components/leads/LeadView.jsx"));
  ({ default: LeadForm } = await vite.ssrLoadModule("/src/components/leads/LeadForm.jsx"));
  ({ default: LeadRequirementsForm } = await vite.ssrLoadModule("/src/components/leads/LeadRequirementsForm.jsx"));
  display = await vite.ssrLoadModule("/src/components/leads/leadDisplay.js");
});

after(async () => vite?.close());

function translatedMarkup(component) {
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n }, component));
}

function render(role, id = "assignee-id", selectedLead = lead, access = { assign: role !== "Team Leader", reassign: role !== "Team Leader", bulkAssign: false }, management = { role, update: role !== "Team Leader", updateRequirements: role !== "Team Leader", updateStatus: true, addNotes: role !== "Team Leader", viewActivity: true }) {
  return translatedMarkup(createElement(LeadView, {
    lead: selectedLead,
    user: { role, id },
    statuses: ["New"],
    assignmentAccess: access,
    managementAccess: management,
    onClose() {},
    onUpdate() { assert.fail("Rendering must not save"); },
    onUpdateRequirements() { assert.fail("Rendering must not save requirements"); },
  }));
}

const editableControls = /<(?:input|select|textarea|form)(?=[\s>])/;
const commonFields = [
  "propertyName", "siteLocation", "areaSqFt", "numberOfFloors", "projectScope",
  "expectedCompletionDate", "siteVisitRequired", "designRequired",
];
const legacyFields = [
  "customerRequirements", "numberOfRooms", "kitchenRequirement",
  "wardrobeRequirement", "livingRoomRequirement", "bedroomRequirement",
  "furnitureRequirement", "civilWork", "interiorWorkRequirements", "otherCustomizations",
  "additionalNotes", "commercialPropertyType",
];
const fieldNames = ["propertyType", "projectType", "requirementDescription", ...commonFields];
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
    assert.doesNotMatch(requirements, /Fixture kitchen|Customer Requirements|Number of Rooms/);
    if (editable) {
      assert.match(requirements, /<form id="lead-requirements-form"/);
      assert.deepEqual([...requirements.matchAll(/\bname="([^"]+)"/g)].map(match => match[1]), fieldNames);
      assert.match(requirements, /type="date"[^>]+min="1000-01-01"[^>]+max="9999-12-31"/);
      assert.match(requirements, /<option value="Office" selected=""/);
    } else {
      assert.doesNotMatch(requirements, editableControls);
    }
    assert.match(markup, /role="tab"[^>]+aria-controls="lead-panel-Activity"/);
    assert.doesNotMatch(markup, /Save Requirements|Update Lead<\/button>/);
  });
}

for (const [role, id] of [["Sales Executive", "different-id"]]) {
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

test("assigned Team Leader can update status but not other Overview fields", () => {
  const overview = panel(render("Team Leader", "assignee-id"), "Overview");
  assert.deepEqual([...overview.matchAll(/<(?:input|select|textarea)\b[^>]*\bname="([^"]+)"/g)].map(match => match[1]), ["leadStatus"]);
});

test("lead management controls are independently permission gated", () => {
  const noAssignment = { assign: false, reassign: false, bulkAssign: false };
  const markup = (flags) => render("Sales Executive", "assignee-id", lead, noAssignment, { role: "Sales Executive", ...flags });
  const none = markup({});
  assert.doesNotMatch(none, /name="leadStatus"|name="remarks"|name="expectedStartDate"|lead-requirements-form|lead-panel-Activity/);
  assert.match(markup({ update: true }), /name="expectedStartDate"/);
  assert.doesNotMatch(markup({ update: true }), /name="remarks"|lead-requirements-form|lead-panel-Activity/);
  assert.match(markup({ updateStatus: true }), /name="leadStatus"/);
  assert.match(markup({ addNotes: true }), /name="remarks"/);
  assert.match(markup({ updateRequirements: true }), /lead-requirements-form/);
  assert.match(markup({ viewActivity: true }), /lead-panel-Activity/);
});

test("assignment control follows the permission for the current assignment state", () => {
  const on = { assign: true, reassign: false, bulkAssign: false };
  const off = { assign: false, reassign: true, bulkAssign: false };
  assert.doesNotMatch(panel(render("Team Leader", "assignee-id", lead, on), "Overview"), /name="assignedSalesPerson"/);
  assert.match(panel(render("Team Leader", "assignee-id", lead, off), "Overview"), /name="assignedSalesPerson"/);
  assert.doesNotMatch(panel(render("Sales Executive", "other-id", lead, off), "Overview"), /name="assignedSalesPerson"/);
});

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
  formData.set("areaSqFt", "20.5");
  formData.set("siteVisitRequired", "true");
  formData.set("falseCeiling", "on");
  t.mock.method(globalThis, "FormData", function () { return formData; });

  let submitted, form;
  function CaptureForm() {
    form = LeadRequirementsForm({
      lead: { ...lead, projectType: projectTypes[0], requirements: { ...lead.requirements, expectedCompletionDate: "2028-02-29T00:00:00.000Z" } },
      onSave: changes => { submitted = changes; },
    });
    return form;
  }
  translatedMarkup(createElement(CaptureForm));
  form.props.onSubmit({ preventDefault() {}, currentTarget: {} });
  assert.deepEqual(submitted, {
    requirements: { areaSqFt: 20.5, expectedCompletionDate: null, falseCeiling: true, siteVisitRequired: true },
  });
});

test("requirements permission can submit the main description independently", t => {
  const formData = new FormData(); formData.set("requirementDescription", "Updated brief");
  t.mock.method(globalThis, "FormData", function () { return formData; });
  let submitted, form;
  function CaptureForm() { form = LeadRequirementsForm({ lead: { ...lead, requirementDescription: "Old brief", requirements: {} }, onSave: changes => { submitted = changes; } }); return form; }
  translatedMarkup(createElement(CaptureForm));
  form.props.onSubmit({ preventDefault() {}, currentTarget: {} });
  assert.deepEqual(submitted, { requirementDescription: "Updated brief" });
});

test("Chinese drawer preserves localized headings while omitting legacy requirements", async () => {
  await i18n.changeLanguage("zh-CN");
  try {
    const markup = render("Admin");
    const requirements = panel(markup, "Requirements");
    assert.ok(requirements.includes(zhCN.leads.fields.propertyType));
    assert.deepEqual([...requirements.matchAll(/\bname="([^"]+)"/g)].map(match => match[1]), fieldNames);
    assert.ok(!requirements.includes("Fixture kitchen"));
    assert.match(panel(markup, "Overview"), /value="Pending" selected=""/);
    assert.ok(markup.includes("Fixture Customer"));
    assert.ok(markup.includes("Residential fixture"));
    assert.doesNotMatch(panel(render("Team Leader"), "Requirements"), editableControls);
  } finally {
    await i18n.changeLanguage("en");
  }
});

const projectTypes = ["Residential Interior Design", "Commercial Interior Design", "Wooden & Modular Furniture Work"];
const propertyTypes = ["Residential", "Commercial", "Office", "Villa", "Apartment", "Other"];

test("Add and Edit Lead offer the correct independent choices and preserve legacy values", () => {
  for (const projectType of [undefined, ...projectTypes, lead.projectType]) {
    const propertyType = projectType === lead.projectType ? projectTypes[1] : "Office";
    const markup = translatedMarkup(createElement(LeadForm, {
      initialData: projectType ? { ...lead, projectType, propertyType } : undefined,
    }));
    assertDropdown(markup, "projectType", projectTypes, projectType);
    assertDropdown(markup, "propertyType", propertyTypes, projectType ? propertyType : undefined);
  }
});

function assertDropdown(markup, name, choices, saved) {
  const select = markup.match(new RegExp(`<select[^>]+name="${name}"[^>]*>(.*?)</select>`))[1];
  const options = [...select.matchAll(/<option([^>]+)>(.*?)<\/option>/g)];
  assert.deepEqual(options.filter(([, attributes]) => !attributes.includes("disabled") && !attributes.includes('value=""'))
    .map(([, , label]) => label.replaceAll("&amp;", "&")), choices);
  if (saved) assert.equal(options.find(([, attributes]) => attributes.includes("selected"))[2].replaceAll("&amp;", "&"), saved);
}

test("Requirements uses Project Type exclusively and both editors get independent dropdowns", () => {
  const examples = ["otherBedrooms", "workstations", "kitchenCabinets"];
  for (const [index, projectType] of projectTypes.entries()) {
    const propertyType = index === 0 ? projectTypes[1] : "Villa";
    const selected = { ...lead, projectType, propertyType, city: "Pune", requirementDescription: "Client brief",
      requirements: { otherBedrooms: 3, workstations: 12, kitchenCabinets: true } };
    const requirements = panel(render("Admin", "assignee-id", selected), "Requirements");
    for (const [otherIndex, name] of examples.entries()) {
      assert.equal(requirements.includes(`name="${name}"`), index === otherIndex);
    }
    const checkedInput = requirements.match(new RegExp(`<input[^>]+name="${examples[index]}"[^>]*>`))?.[0];
    assert.match(checkedInput ?? "", /\btype="checkbox"/);
    assert.match(checkedInput ?? "", /\bchecked=""/);
    for (const [field, choices, saved] of [["propertyType", propertyTypes, propertyType], ["projectType", projectTypes, projectType]]) {
      assertDropdown(requirements, field, choices, saved);
      assert.ok(panel(render("Sales Executive", "assignee-id", selected), "Requirements").includes(`name="${field}"`));
    }
    assert.equal([...requirements.matchAll(/type="checkbox"/g)].length, [18, 20, 13][index]);
    for (const name of legacyFields) assert.ok(!requirements.includes(`name="${name}"`), name);
    for (const value of ["Pune", "Client brief", "2,50,000"]) assert.ok(requirements.includes(value));
    assert.match(requirements, /name="requirementDescription"/);
    assert.doesNotMatch(requirements, /name="(?:city|estimatedProjectBudget|customerBudget)"/);
  }
  const saved = { ...lead, projectType: projectTypes[1], requirements: {
    siteLocation: "Saved address", commercialPropertyType: "Office", otherBedrooms: 4, workstations: 12,
  } };
  const requirements = panel(render("Team Leader", "assignee-id", saved), "Requirements");
  assert.doesNotMatch(requirements, editableControls);
  for (const value of ["Saved address", "Workstations"]) {
    assert.ok(requirements.includes(value));
  }
  assert.doesNotMatch(requirements, /Other Bedrooms/);
});

test("Requirements submits typed changes for the active section and leaves hidden values out", t => {
  const formData = new FormData();
  formData.set("projectScope", "Partial Interior");
  formData.set("designRequired", "false");
  formData.set("cabins", "on");
  formData.set("conferenceRoom", "on");
  formData.set("propertyType", "Villa");
  formData.set("projectType", projectTypes[1]);
  t.mock.method(globalThis, "FormData", function () { return formData; });

  let changes, form;
  function CaptureForm() {
    form = LeadRequirementsForm({
      lead: { projectType: projectTypes[1], propertyType: projectTypes[2],
        requirements: { livingRoom: true, otherBedrooms: 3, workstations: 12 } },
      onSave: values => { changes = values; },
    });
    return form;
  }
  translatedMarkup(createElement(CaptureForm));
  form.props.onSubmit({ preventDefault() {}, currentTarget: {} });
  assert.deepEqual(changes, {
    propertyType: "Villa",
    requirements: {
      projectScope: "Partial Interior", designRequired: false,
      workSelections: { cabins: true, workstations: false }, conferenceRoom: true,
    },
  });
});

test("A saved unselection overrides a legacy count when Requirements is reopened", () => {
  const requirements = panel(render("Admin", "assignee-id", {
    ...lead, projectType: projectTypes[1],
    requirements: { workstations: 12, workSelections: { workstations: false, cabins: true } },
  }), "Requirements");
  assert.doesNotMatch(requirements.match(/<input[^>]+name="workstations"[^>]*>/)[0], /checked/);
  assert.match(requirements.match(/<input[^>]+name="cabins"[^>]*>/)[0], /checked/);
});

test("catalogs match and lead display preserves custom values and calendar days", () => {
  const keys = (catalog, prefix = "") => Object.entries(catalog).flatMap(([key, value]) =>
    typeof value === "string" ? prefix + key : keys(value, prefix + key + ".")
  ).sort();
  assert.deepEqual(keys(en).filter(key => !keys(zhCN).includes(key)), []);
  const t = i18n.getFixedT("zh-CN");
  assert.equal(display.leadValueLabel(t, "leadStatus", "follow-Up"), zhCN.leads.statuses.followup);
  assert.equal(display.leadValueLabel(t, "leadStatus", "Custom / Waiting"), "Custom / Waiting");
  assert.equal(display.leadValueLabel(t, "remarks", "New"), "New");
  assert.equal(display.leadDate("2028-02-29T00:00:00.000Z", "zh-CN"), "2028/2/29");
});
