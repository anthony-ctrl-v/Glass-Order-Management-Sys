import assert from "node:assert/strict";
import test from "node:test";
import {
  availableProductionScanActions,
  assertProductionScanAction,
  canUpdateProductionDepartment,
} from "./production-scan-rules.js";

test("the first applicable task can be staged, started, or marked ready", () => {
  assert.deepEqual(availableProductionScanActions("PENDING", []), ["STAGED", "IN_PROGRESS", "READY"]);
});

test("a later task can only be received after all prior tasks are ready", () => {
  assert.deepEqual(availableProductionScanActions("PENDING", ["READY", "READY"]), ["RECEIVED"]);
  assert.deepEqual(availableProductionScanActions("PENDING", ["READY", "IN_PROGRESS"]), []);
  assert.throws(() => assertProductionScanAction("PENDING", "RECEIVED", ["READY", "IN_PROGRESS"]), /must be marked Ready/);
});

test("the previous department can stage the next task after all prior work is ready", () => {
  assert.equal(
    assertProductionScanAction("PENDING", "STAGED_FOR_NEXT_DEPARTMENT", ["READY", "READY"]),
    undefined,
  );
  assert.throws(
    () => assertProductionScanAction("PENDING", "STAGED_FOR_NEXT_DEPARTMENT", ["READY", "IN_PROGRESS"]),
    /must be marked Ready/,
  );
  assert.throws(
    () => assertProductionScanAction("PENDING", "STAGED_FOR_NEXT_DEPARTMENT", []),
    /no prior department/,
  );
});

test("the receiving department confirms a sender-staged task before working", () => {
  assert.deepEqual(
    availableProductionScanActions("STAGED", ["READY"], "STAGED_FOR_NEXT_DEPARTMENT"),
    ["RECEIVED"],
  );
  assert.equal(
    assertProductionScanAction("STAGED", "RECEIVED", ["READY"], "STAGED_FOR_NEXT_DEPARTMENT"),
    undefined,
  );
  assert.throws(
    () => assertProductionScanAction("STAGED", "RECEIVED", ["READY"], "STAGED"),
    /not staged by the previous department/,
  );
});

test("receiving is unavailable for the first applicable task", () => {
  assert.throws(() => assertProductionScanAction("PENDING", "RECEIVED", []), /no prior handoff/);
});

test("task statuses only advance through staged, in progress, and ready", () => {
  assert.deepEqual(availableProductionScanActions("RECEIVED", []), ["STAGED", "IN_PROGRESS", "READY"]);
  assert.deepEqual(availableProductionScanActions("STAGED", []), ["IN_PROGRESS", "READY"]);
  assert.deepEqual(availableProductionScanActions("IN_PROGRESS", []), ["READY"]);
  assert.deepEqual(availableProductionScanActions("READY", []), []);
  assert.throws(() => assertProductionScanAction("READY", "STAGED", []), /cannot be changed from ready/);
});

test("production staff can only update tasks assigned to their departments", () => {
  const assignedDepartments = new Set(["cutting"]);

  assert.equal(canUpdateProductionDepartment("PRODUCTION_STAFF", "cutting", assignedDepartments), true);
  assert.equal(canUpdateProductionDepartment("PRODUCTION_STAFF", "painting", assignedDepartments), false);
  assert.equal(canUpdateProductionDepartment("SUPERVISOR", "painting", assignedDepartments), true);
  assert.equal(canUpdateProductionDepartment("ADMINISTRATOR", "painting", assignedDepartments), true);
});
