import assert from "node:assert/strict";
import test from "node:test";
import { ConflictError } from "./errors.js";
import {
  assertChecklistContentCanBeEdited,
  assertChecklistStepDepartmentCanBeChanged,
  assertChecklistTaskIsUnstarted,
  assertTargetMatchesChecklistScope,
} from "./checklist-edit-rules.js";

const releasedOrder = { status: "OPEN" as const, releasedAt: new Date() };
const pendingTask = { startedAt: null, status: "PENDING" as const, scanEventCount: 0 };

test("checklist content edits require a released, non-cancelled order", () => {
  assert.doesNotThrow(() => assertChecklistContentCanBeEdited(releasedOrder));
  assert.throws(() => assertChecklistContentCanBeEdited({ ...releasedOrder, releasedAt: null }), ConflictError);
  assert.throws(() => assertChecklistContentCanBeEdited({ ...releasedOrder, status: "CANCELLED" }), ConflictError);
});

test("started tasks and tasks with scan history cannot be edited or removed", () => {
  assert.doesNotThrow(() => assertChecklistTaskIsUnstarted(pendingTask));
  assert.throws(() => assertChecklistTaskIsUnstarted({ ...pendingTask, startedAt: new Date() }), ConflictError);
  assert.throws(() => assertChecklistTaskIsUnstarted({ ...pendingTask, scanEventCount: 1 }), ConflictError);
  assert.throws(() => assertChecklistTaskIsUnstarted({ ...pendingTask, status: "READY" }), ConflictError);
});

test("a step department can change only before any task in the step starts", () => {
  assert.doesNotThrow(() => assertChecklistStepDepartmentCanBeChanged([pendingTask, pendingTask]));
  assert.throws(() => assertChecklistStepDepartmentCanBeChanged([
    pendingTask,
    { ...pendingTask, startedAt: new Date() },
  ]), ConflictError);
});

test("added task target kind must match its checklist step scope", () => {
  assert.doesNotThrow(() => assertTargetMatchesChecklistScope("PANE", "PANE"));
  assert.doesNotThrow(() => assertTargetMatchesChecklistScope("UNIT", "UNIT"));
  assert.throws(() => assertTargetMatchesChecklistScope("PANE", "UNIT"), ConflictError);
});
