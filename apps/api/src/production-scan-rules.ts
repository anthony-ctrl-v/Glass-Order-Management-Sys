import { ConflictError } from "./errors.js";

export const productionScanActions = [
  "RECEIVED",
  "STAGED",
  "IN_PROGRESS",
  "READY",
  "STAGED_FOR_NEXT_DEPARTMENT",
] as const;
export const productionTaskStatuses = ["PENDING", "RECEIVED", "STAGED", "IN_PROGRESS", "READY"] as const;

export type ProductionScanAction = typeof productionScanActions[number];
export type ProductionTaskStatus = typeof productionTaskStatuses[number];
export type ScanActorRole = "ADMINISTRATOR" | "SUPERVISOR" | "PRODUCTION_STAFF";

export function canUpdateProductionDepartment(
  role: ScanActorRole,
  departmentId: string,
  assignedDepartmentIds: ReadonlySet<string>,
) {
  return role !== "PRODUCTION_STAFF" || assignedDepartmentIds.has(departmentId);
}

export function availableProductionScanActions(
  status: ProductionTaskStatus,
  previousTaskStatuses: ProductionTaskStatus[],
  latestAction: ProductionScanAction | null = null,
): ProductionScanAction[] {
  if (status === "PENDING" && previousTaskStatuses.length > 0) {
    return previousTaskStatuses.every((previousStatus) => previousStatus === "READY") ? ["RECEIVED"] : [];
  }
  if (status === "STAGED" && latestAction === "STAGED_FOR_NEXT_DEPARTMENT") return ["RECEIVED"];
  if (status === "PENDING" || status === "RECEIVED") return ["STAGED", "IN_PROGRESS", "READY"];
  if (status === "STAGED") return ["IN_PROGRESS", "READY"];
  if (status === "IN_PROGRESS") return ["READY"];
  return [];
}

export function assertProductionScanAction(
  status: ProductionTaskStatus,
  action: ProductionScanAction,
  previousTaskStatuses: ProductionTaskStatus[],
  latestAction: ProductionScanAction | null = null,
) {
  if (availableProductionScanActions(status, previousTaskStatuses, latestAction).includes(action)) return;
  if (action === "STAGED_FOR_NEXT_DEPARTMENT") {
    if (status !== "PENDING") {
      throw new ConflictError(`This task cannot be changed from ${status.replaceAll("_", " ").toLowerCase()}.`);
    }
    if (previousTaskStatuses.length === 0) {
      throw new ConflictError("This is the first applicable production step and has no prior department.");
    }
    if (!previousTaskStatuses.every((previousStatus) => previousStatus === "READY")) {
      throw new ConflictError("Previous production work must be marked Ready before it can be staged at the next department.");
    }
    return;
  }
  if (action === "RECEIVED" && previousTaskStatuses.length === 0) {
    throw new ConflictError("This is the first applicable production step and has no prior handoff.");
  }
  if (action === "RECEIVED" && !previousTaskStatuses.every((previousStatus) => previousStatus === "READY")) {
    throw new ConflictError("Previous production work must be marked Ready before it can be received.");
  }
  if (
    action === "RECEIVED"
    && status === "STAGED"
    && latestAction !== "STAGED_FOR_NEXT_DEPARTMENT"
  ) {
    throw new ConflictError("This task was not staged by the previous department.");
  }
  if (
    status === "PENDING"
    && previousTaskStatuses.length > 0
    && action !== "RECEIVED"
  ) {
    throw new ConflictError("Receive this work before changing its production status.");
  }
  throw new ConflictError(`This task cannot be changed from ${status.replaceAll("_", " ").toLowerCase()}.`);
}
