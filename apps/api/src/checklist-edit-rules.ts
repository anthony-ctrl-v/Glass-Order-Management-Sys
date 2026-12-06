import type { OrderStatus, ProductionTaskStatus } from "@prisma/client";
import { ConflictError } from "./errors.js";

type ChecklistTaskState = {
  startedAt: Date | null;
  status: ProductionTaskStatus;
  scanEventCount: number;
};

export function assertChecklistContentCanBeEdited(order: {
  status: OrderStatus;
  releasedAt: Date | null;
}): void {
  if (!order.releasedAt) {
    throw new ConflictError("Checklist content can only be edited after an order is released.");
  }
  if (order.status === "CANCELLED") {
    throw new ConflictError("Checklist content on cancelled orders cannot be edited.");
  }
}

export function assertChecklistTaskIsUnstarted(task: ChecklistTaskState): void {
  if (task.startedAt || task.status !== "PENDING" || task.scanEventCount > 0) {
    throw new ConflictError("Checklist tasks with production activity cannot be edited or removed.");
  }
}

export function assertChecklistStepDepartmentCanBeChanged(tasks: ChecklistTaskState[]): void {
  if (tasks.some((task) => task.startedAt || task.status !== "PENDING" || task.scanEventCount > 0)) {
    throw new ConflictError("A checklist step's department cannot be changed after work has started.");
  }
}

export function assertTargetMatchesChecklistScope(
  scope: "PANE" | "UNIT",
  targetKind: "PANE" | "UNIT",
): void {
  if (scope !== targetKind) {
    throw new ConflictError(`This checklist step requires a ${scope.toLowerCase()} target.`);
  }
}
