import type { OrderStatus } from "@prisma/client";
import { ConflictError } from "./errors.js";

export function assertChecklistCanBeReordered(input: {
  status: OrderStatus;
  releasedAt: Date | null;
  hasStarted: boolean;
  currentSteps: Array<{ id: string; stepCodeSnapshot: string; scopeSnapshot: "PANE" | "UNIT" }>;
  requestedStepIds: string[];
}) {
  if (!input.releasedAt) {
    throw new ConflictError("Checklists can only be reordered after an order is released.");
  }
  if (input.status === "CANCELLED") {
    throw new ConflictError("Cancelled orders cannot have their checklists reordered.");
  }
  if (input.hasStarted) {
    throw new ConflictError("A checklist cannot be reordered after production has started.");
  }
  const currentStepIds = input.currentSteps.map(({ id }) => id);
  if (
    currentStepIds.length !== input.requestedStepIds.length
    || new Set(input.requestedStepIds).size !== input.requestedStepIds.length
    || currentStepIds.some((id) => !input.requestedStepIds.includes(id))
  ) {
    throw new ConflictError("Reordering must include every existing checklist step; steps cannot be added or removed.");
  }

  const stepsById = new Map(input.currentSteps.map((step) => [step.id, step]));
  const requestedSteps = input.requestedStepIds.map((id) => stepsById.get(id)!);
  const firstUnitStepIndex = requestedSteps.findIndex(({ scopeSnapshot }) => scopeSnapshot === "UNIT");
  if (
    firstUnitStepIndex >= 0
    && requestedSteps.slice(firstUnitStepIndex).some(({ scopeSnapshot }) => scopeSnapshot === "PANE")
  ) {
    throw new ConflictError("Pane work must remain before unit assembly.");
  }

  const laminationIndex = requestedSteps.findIndex(({ stepCodeSnapshot }) => stepCodeSnapshot === "LAMINATION");
  const insulationIndex = requestedSteps.findIndex(({ stepCodeSnapshot }) => stepCodeSnapshot === "INSULATION");
  if (laminationIndex >= 0 && insulationIndex >= 0 && laminationIndex > insulationIndex) {
    throw new ConflictError("Lamination must remain before insulation.");
  }
}
