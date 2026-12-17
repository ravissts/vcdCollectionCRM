import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSalespersonReport } from "../src/components/reports/salespersonReport.js";

test("includes every Sales Executive even when one has no assigned leads", () => {
  const users = [
    { _id: "active", name: "Assigned Executive", role: "Sales Executive" },
    { _id: "zero", name: "Unassigned Executive", role: "Sales Executive" },
  ];
  const leads = [
    { _id: "1", assignedSalesPerson: "active", leadStatus: "Won" },
    { _id: "2", assignedSalesPerson: { _id: "active" }, leadStatus: "Lost" },
    { _id: "3", assignedSalesPerson: "active", leadStatus: "Follow-up" },
  ];
  assert.deepEqual(buildSalespersonReport(users, leads).rows, [
    { id: "active", name: "Assigned Executive", assigned: 3, won: 1, lost: 1, pending: 1 },
    { id: "zero", name: "Unassigned Executive", assigned: 0, won: 0, lost: 0, pending: 0 },
  ]);
});

test("counts current assignments once, separating won, lost and pending", () => {
  const users = [{ _id: "a", name: "Asha", role: "Sales Executive" }, { _id: "b", name: "Bina", role: "Sales Executive", isActive: false }, { _id: "c", name: "Team", role: "Team Leader" }];
  const leads = [
    { _id: "1", assignedSalesPerson: { _id: "a" }, leadStatus: "Won" },
    { _id: "1", assignedSalesPerson: { _id: "a" }, leadStatus: "Won" },
    { _id: "2", assignedSalesPerson: "a", leadStatus: "Lost" },
    { _id: "3", assignedSalesPerson: "a", leadStatus: "Approved" },
    { _id: "4", assignedSalesPerson: "a", leadStatus: "On Hold" },
    { _id: "5", assignedSalesPerson: "b", leadStatus: "New" },
    { _id: "6", assignedSalesPerson: "a", leadStatus: "unrecognized" },
    { _id: "7", assignedSalesPerson: "c", leadStatus: "Won" },
  ];
  const result = buildSalespersonReport(users, leads);
  assert.deepEqual(result.rows, [
    { id: "a", name: "Asha", assigned: 5, won: 1, lost: 1, pending: 2 },
    { id: "b", name: "Bina", assigned: 1, won: 0, lost: 0, pending: 1 },
    { id: "c", name: "Team", assigned: 1, won: 1, lost: 0, pending: 0 },
  ]);
  assert.equal(result.unclassified, 1);
});

test("includes team leaders with no leads and excludes admins", () => {
  const users = [{ _id: "a", name: "Admin", role: "Admin" }, { _id: "b", name: "Aditi", role: "Team Leader" }, { _id: "c", name: "Ankita", role: "Sales Executive" }, { _id: "d", name: "Anurag", role: "Team Leader" }];
  const leads = [{ _id: "1", assignedSalesPerson: "c", leadStatus: "Won" }, { _id: "2", assignedSalesPerson: "d", leadStatus: "Lost" }, { _id: "3", assignedSalesPerson: "a", leadStatus: "Won" }];
  assert.deepEqual(buildSalespersonReport(users, leads).rows, [
    { id: "b", name: "Aditi", assigned: 0, won: 0, lost: 0, pending: 0 },
    { id: "c", name: "Ankita", assigned: 1, won: 1, lost: 0, pending: 0 },
    { id: "d", name: "Anurag", assigned: 1, won: 0, lost: 1, pending: 0 },
  ]);
});

test("a restricted user's report never invents other salesperson rows", () => {
  const result = buildSalespersonReport([{ id: "a", name: "Asha", role: "Sales Executive" }], [{ _id: "1", assignedSalesPerson: "b", leadStatus: "Won" }]);
  assert.deepEqual(result.rows, [{ id: "a", name: "Asha", assigned: 0, won: 0, lost: 0, pending: 0 }]);
});
