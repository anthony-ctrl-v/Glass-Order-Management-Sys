export type ProductionReadinessStatus =
  | "CANCELLED"
  | "NOT_RELEASED"
  | "CHECKLIST_UNAVAILABLE"
  | "INCOMPLETE"
  | "READY_TO_SHIP";

type ProductionReadinessInput = {
  orderStatus: "DRAFT" | "OPEN" | "CANCELLED";
  releasedAt: Date | null;
  hasChecklist: boolean;
  totalTasks: number;
  incompleteTasks: number;
};

export function calculateProductionReadiness(input: ProductionReadinessInput) {
  const completedTasks = input.totalTasks - input.incompleteTasks;
  const status: ProductionReadinessStatus = input.orderStatus === "CANCELLED"
    ? "CANCELLED"
    : !input.releasedAt
      ? "NOT_RELEASED"
      : !input.hasChecklist || input.totalTasks === 0
        ? "CHECKLIST_UNAVAILABLE"
        : input.incompleteTasks === 0
          ? "READY_TO_SHIP"
          : "INCOMPLETE";

  return { status, totalTasks: input.totalTasks, completedTasks };
}
