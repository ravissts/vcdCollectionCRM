import { test } from "node:test";
import assert from "node:assert/strict";
import { duplicateLeadMessage } from "../src/components/leads/leadDuplicateValidation.js";

test("lead creation checks existing mobile and normalized email", () => {
  const leads = [{ mobileNumber: "9000000001", emailAddress: "Person@Gmail.com" }];
  assert.match(duplicateLeadMessage(leads, { mobileNumber: "9000000001" }), /mobile number already exists/i);
  assert.match(duplicateLeadMessage(leads, { mobileNumber: "9000000002", emailAddress: " PERSON@gmail.com " }), /email address already exists/i);
  assert.equal(duplicateLeadMessage(leads, { mobileNumber: "9000000002", emailAddress: "" }), "");
  assert.equal(duplicateLeadMessage(leads, { mobileNumber: "9000000002", emailAddress: "new@example.com" }), "");
});
