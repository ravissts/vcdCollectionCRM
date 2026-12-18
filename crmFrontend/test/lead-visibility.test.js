import { test } from "node:test";
import assert from "node:assert/strict";
import { hasLeadVisibility } from "../src/components/leads/leadVisibility.js";

test("lead list access requires an explicitly enabled visibility scope", () => {
  assert.equal(hasLeadVisibility(null), false);
  assert.equal(hasLeadVisibility({ all: false, team: false, assigned: false }), false);
  assert.equal(hasLeadVisibility({ all: "true" }), false);
  for (const key of ["all", "team", "assigned"]) assert.equal(hasLeadVisibility({ [key]: true }), true);
});
