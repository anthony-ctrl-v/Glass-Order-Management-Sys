import assert from "node:assert/strict";
import test from "node:test";
import { calculateProductionReadiness } from "./production-readiness.js";

const releasedAt = new Date("2026-12-01T10:00:00.000Z");

test("ready to ship requires a released order with a checklist and every task ready", () => {
  assert.deepEqual(calculateProductionReadiness({
    orderStatus: "OPEN",
    releasedAt,
    hasChecklist: true,
    totalTasks: 5,
    incompleteTasks: 0,
  }), {
    status: "READY_TO_SHIP",
    totalTasks: 5,
    completedTasks: 5,
  });
});

test("incomplete production tasks prevent ready-to-ship status", () => {
  assert.deepEqual(calculateProductionReadiness({
    orderStatus: "OPEN",
    releasedAt,
    hasChecklist: true,
    totalTasks: 5,
    incompleteTasks: 1,
  }), {
    status: "INCOMPLETE",
    totalTasks: 5,
    completedTasks: 4,
  });
});

test("unreleased, cancelled, and legacy orders without checklists are not ready to ship", () => {
  const base = { hasChecklist: true, totalTasks: 5, incompleteTasks: 0 };

  assert.equal(calculateProductionReadiness({
    ...base,
    orderStatus: "OPEN",
    releasedAt: null,
  }).status, "NOT_RELEASED");
  assert.equal(calculateProductionReadiness({
    ...base,
    orderStatus: "CANCELLED",
    releasedAt,
  }).status, "CANCELLED");
  assert.equal(calculateProductionReadiness({
    ...base,
    orderStatus: "OPEN",
    releasedAt,
    hasChecklist: false,
  }).status, "CHECKLIST_UNAVAILABLE");
  assert.equal(calculateProductionReadiness({
    ...base,
    orderStatus: "OPEN",
    releasedAt,
    totalTasks: 0,
  }).status, "CHECKLIST_UNAVAILABLE");
});
