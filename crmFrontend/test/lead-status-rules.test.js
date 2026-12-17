import { test } from "node:test";
import assert from "node:assert/strict";
import { standardStatuses, displayStatus, editableDisplayStatus, isSalesStatusLocked } from "../src/components/leads/leadStatusRules.js";

test("drawer provides four statuses and maps legacy working values to Pending", () => {
  assert.deepEqual(standardStatuses, ["Pending", "Won", "Lost", "Closed"]);
  for (const status of ["Pending", "New", "Contacted", "In Progress", "On Hold"]) {
    assert.equal(displayStatus(status), "Pending");
    assert.equal(isSalesStatusLocked(status), false);
  }
});

test("terminal, legacy converted and unknown statuses are locked for sales", () => {
  for (const status of ["Won", "Lost", "Closed", "Converted", "unknown"]) assert.equal(isSalesStatusLocked(status), true);
  assert.equal(displayStatus("Converted"), "Won");
  assert.equal(displayStatus("unknown"), "");
});


test("assigned status remains visible in the editor without becoming a manual choice", () => {
  assert.equal(editableDisplayStatus("Assigned"), "Assigned");
  assert.equal(editableDisplayStatus("New"), "Pending");
  assert.equal(editableDisplayStatus("Follow-up"), "Follow-up");
  assert.equal(standardStatuses.includes("Assigned"), false);
  assert.equal(isSalesStatusLocked("Assigned"), false);
});
