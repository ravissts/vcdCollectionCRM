import { test } from "node:test";
import assert from "node:assert/strict";
import { countLeadOverview, countLeadStatusChart, countLeadSources, countSalespersonWins } from "../src/components/dashboard/leadOverview.js";

test("lead overview counts only exact statuses while total includes every lead", () => {
  const leads = ["New", "New", "Pending", "Won", "Lost", "Closed", "Converted", "new", null].map((leadStatus) => ({ leadStatus }));
  assert.deepEqual(countLeadOverview(leads), { All: 9, New: 2, Pending: 1, Won: 1, Lost: 1 });
  assert.deepEqual(countLeadOverview([]), { All: 0, New: 0, Pending: 0, Won: 0, Lost: 0 });
});

test("chart uses exact lead statuses and the quotation API total", () => {
  const leads = ["New", "Assigned", "Contacted", "Won", "Lost", "Pending", "Converted", "new"].map((leadStatus) => ({ leadStatus }));
  assert.deepEqual(countLeadStatusChart(leads, 4), { New: 1, Assigned: 1, Contacted: 1, Won: 1, Lost: 1, "Total Quotations": 4 });
  assert.deepEqual(countLeadStatusChart([], 0), { New: 0, Assigned: 0, Contacted: 0, Won: 0, Lost: 0, "Total Quotations": 0 });
});

test("lead sources count every lead and combine blank sources with Other", () => {
  const leads = [{ leadSource: "Website" }, { leadSource: " Website " }, { leadSource: "Other" }, { leadSource: " " }, {}, { leadSource: null }, { leadSource: "Referral" }];
  assert.deepEqual(countLeadSources(leads), [{ name: "Other", value: 4 }, { name: "Website", value: 2 }, { name: "Referral", value: 1 }]);
  assert.deepEqual(countLeadSources([]), []);
});

test("salesperson wins include both roles and direct assignments only", () => {
  const users = [{ _id: "1", name: "A", role: "Sales Executive" }, { _id: "2", name: "B", role: "Team Leader" }, { _id: "3", name: "C", role: "Admin" }, { _id: "4", name: "D", role: "Sales Executive" }];
  const leads = [{ assignedSalesPerson: { _id: "1" }, leadStatus: "Won" }, { assignedSalesPerson: "2", leadStatus: "Won" }, { assignedSalesPerson: "1", leadStatus: "Converted" }, { assignedSalesPerson: "3", leadStatus: "Won" }, { assignedSalesPerson: null, leadStatus: "Won" }];
  assert.deepEqual(countSalespersonWins(users, leads), [{ id: "1", name: "A", won: 1, total: 2, performance: 50 }, { id: "2", name: "B", won: 1, total: 1, performance: 100 }, { id: "4", name: "D", won: 0, total: 0, performance: 0 }]);
});
