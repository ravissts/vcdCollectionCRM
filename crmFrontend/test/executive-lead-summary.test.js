import { test } from "node:test";
import assert from "node:assert/strict";
import { countExecutiveLeads, executiveLeadPerformance } from "../src/components/dashboard/executiveLeadSummary.js";
import { countLeadOverview } from "../src/components/dashboard/leadOverview.js";
import { isTeamMemberNewStatus } from "../src/components/leads/leadStatusRules.js";

test("team dashboards and New filter include assigned leads without changing Admin counts", () => {
  const leads = ["Assigned", "New", "Pending", "Won", "Lost", "Closed"].map(leadStatus => ({ leadStatus }));
  assert.deepEqual(countExecutiveLeads(leads), { All: 6, New: 2, Pending: 1, Won: 1, Lost: 1, Closed: 1 });
  assert.equal(countLeadOverview(leads).New, 1);
  assert.deepEqual(leads.filter(lead => isTeamMemberNewStatus(lead.leadStatus)).map(lead => lead.leadStatus), ["Assigned", "New"]);
});

test("executive cards count exact statuses and include all assigned leads in total", () => {
  const leads = ["New", "Pending", "Won", "Lost", "Closed", "Converted", "new", null].map((leadStatus) => ({ leadStatus }));
  assert.deepEqual(countExecutiveLeads(leads), { All: 8, New: 1, Pending: 1, Won: 1, Lost: 1, Closed: 1 });
  assert.deepEqual(countExecutiveLeads([]), { All: 0, New: 0, Pending: 0, Won: 0, Lost: 0, Closed: 0 });
});

test("performance uses all assigned leads and handles zero leads", () => {
  assert.equal(executiveLeadPerformance(countExecutiveLeads([{ leadStatus: "Won" }, { leadStatus: "New" }, { leadStatus: "Converted" }, { leadStatus: "Lost" }])), 25);
  assert.equal(executiveLeadPerformance(countExecutiveLeads([])), 0);
  assert.equal(executiveLeadPerformance(countExecutiveLeads([{ leadStatus: "Won" }])), 100);
});
