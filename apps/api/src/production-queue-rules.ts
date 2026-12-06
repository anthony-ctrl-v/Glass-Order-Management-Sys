import type { ProductionTaskStatus } from "./production-scan-rules.js";

type ProductionQueueSortKey = {
  orderDueDate: Date | null;
  orderNumber: number;
  isLate: boolean;
  isOrderPastDue: boolean;
};

export function elapsedWeekdaysSince(start: Date, now: Date) {
  let weekdays = 0;
  const day = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 1));
  const lastDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  while (day.getTime() <= lastDay) {
    const weekday = day.getUTCDay();
    if (weekday !== 0 && weekday !== 6) weekdays += 1;
    day.setUTCDate(day.getUTCDate() + 1);
  }

  return weekdays;
}

export function isOrderPastDue(dueDate: Date | null, now: Date) {
  if (!dueDate) return false;

  const dueDay = Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth(), dueDate.getUTCDate());
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return dueDay < today;
}

export function compareProductionQueueTasks(left: ProductionQueueSortKey, right: ProductionQueueSortKey) {
  return Number(right.isOrderPastDue) - Number(left.isOrderPastDue)
    || (left.isOrderPastDue && right.isOrderPastDue
      ? (left.orderDueDate?.getTime() ?? Number.POSITIVE_INFINITY)
        - (right.orderDueDate?.getTime() ?? Number.POSITIVE_INFINITY)
      : 0)
    || Number(right.isLate) - Number(left.isLate)
    || left.orderNumber - right.orderNumber;
}

export function productionTaskDelay(
  status: ProductionTaskStatus,
  latestScanAt: Date | null,
  targetWorkdays: number,
  now: Date,
) {
  if ((status !== "STAGED" && status !== "IN_PROGRESS") || !latestScanAt) {
    return { elapsedWorkdays: null, isLate: false };
  }

  const elapsedWorkdays = elapsedWeekdaysSince(latestScanAt, now);
  return {
    elapsedWorkdays,
    isLate: elapsedWorkdays > targetWorkdays,
  };
}
