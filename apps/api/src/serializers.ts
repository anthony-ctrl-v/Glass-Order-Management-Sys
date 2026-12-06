import { Prisma } from "@prisma/client";
import { glassUnitInclude, serializeUnit } from "./glass-specifications.js";
import { calculateProductionReadiness } from "./production-readiness.js";

export const orderInclude = {
  items: { orderBy: { lineNumber: "asc" as const }, include: { glassUnit: { include: glassUnitInclude } } },
  customer: true,
  checklistSteps: {
    select: {
      _count: { select: { tasks: true } },
      tasks: { where: { status: { not: "READY" } }, select: { id: true } },
    },
  },
} as const;

type OrderWithItems = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export function serializeOrder(order: OrderWithItems) {
  const { checklistSteps, ...orderFields } = order;
  const items = order.items.map((item) => ({
    ...item,
    unitPrice: item.unitPrice.toFixed(2),
    lineTotal: item.unitPrice.mul(item.quantity).toFixed(2),
    glassUnit: item.glassUnit ? serializeUnit(item.glassUnit) : null,
  }));
  const total = order.items.reduce(
    (sum, item) => sum.add(item.unitPrice.mul(item.quantity)),
    new Prisma.Decimal(0),
  );
  const totalTasks = checklistSteps.reduce((total, step) => total + step._count.tasks, 0);
  const incompleteTasks = checklistSteps.reduce((total, step) => total + step.tasks.length, 0);

  return {
    ...orderFields,
    productionReadiness: calculateProductionReadiness({
      orderStatus: order.status,
      releasedAt: order.releasedAt,
      hasChecklist: checklistSteps.length > 0,
      totalTasks,
      incompleteTasks,
    }),
    dueDate: order.dueDate?.toISOString().slice(0, 10) ?? null,
    totalPrice: total.toFixed(2),
    items,
  };
}
