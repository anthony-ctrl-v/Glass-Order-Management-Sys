import assert from "node:assert/strict";
import test from "node:test";
import { ConflictError } from "./errors.js";
import { assertChecklistCanBeReordered } from "./checklist-ordering.js";

const checklist = {
  status: "OPEN" as const,
  releasedAt: new Date(),
  hasStarted: false,
  currentSteps: [
    { id: "step-1", stepCodeSnapshot: "CUTTING", scopeSnapshot: "PANE" as const },
    { id: "step-2", stepCodeSnapshot: "LAMINATION", scopeSnapshot: "UNIT" as const },
    { id: "step-3", stepCodeSnapshot: "INSULATION", scopeSnapshot: "UNIT" as const },
  ],
};

test("allows changing the order of every existing checklist step", () => {
  const paneAndUnitSteps = {
    ...checklist,
    currentSteps: [
      checklist.currentSteps[0]!,
      { id: "step-4", stepCodeSnapshot: "CUSTOM_PANE", scopeSnapshot: "PANE" as const },
      checklist.currentSteps[1]!,
      checklist.currentSteps[2]!,
    ],
  };
  assert.doesNotThrow(() => assertChecklistCanBeReordered({
    ...paneAndUnitSteps,
    requestedStepIds: ["step-4", "step-1", "step-2", "step-3"],
  }));
});

test("rejects checklist edits that add or remove a step", () => {
  for (const requestedStepIds of [
    ["step-1", "step-2"],
    ["step-1", "step-2", "step-3", "step-4"],
  ]) {
    assert.throws(() => assertChecklistCanBeReordered({
      ...checklist,
      requestedStepIds,
    }), ConflictError);
  }
});

test("rejects reordering after production starts or an order is cancelled", () => {
  assert.throws(() => assertChecklistCanBeReordered({
    ...checklist,
    hasStarted: true,
    requestedStepIds: ["step-3", "step-1", "step-2"],
  }), ConflictError);
  assert.throws(() => assertChecklistCanBeReordered({
    ...checklist,
    status: "CANCELLED",
    requestedStepIds: ["step-3", "step-1", "step-2"],
  }), ConflictError);
});

test("keeps pane work before assembly and lamination before insulation", () => {
  assert.throws(() => assertChecklistCanBeReordered({
    ...checklist,
    requestedStepIds: ["step-2", "step-1", "step-3"],
  }), /Pane work must remain before unit assembly/);
  assert.throws(() => assertChecklistCanBeReordered({
    ...checklist,
    requestedStepIds: ["step-1", "step-3", "step-2"],
  }), /Lamination must remain before insulation/);
});
