import { Router, type Response } from "express";
import type { Prisma } from "@prisma/client";
import { resolveStaffSession } from "./auth.js";
import { ConflictError, NotFoundError } from "./errors.js";
import { lockOrder } from "./order-lock.js";
import {
  availableProductionScanActions,
  assertProductionScanAction,
  canUpdateProductionDepartment,
} from "./production-scan-rules.js";
import { productionScanEventHub } from "./production-scan-events.js";
import { prisma } from "./db.js";
import { productionScanSchema, scanIdentifierSchema } from "./validation.js";

type ScanTargetClient = Pick<Prisma.TransactionClient, "physicalGlassUnit" | "physicalPane">;

type PhysicalScanTarget = {
  identifier: string;
  kind: "UNIT" | "PANE";
  orderId: string;
  orderNumber: number;
  orderStatus: "DRAFT" | "OPEN" | "CANCELLED";
  releasedAt: Date | null;
  unitId: string;
  unitIdentifier: string;
  unitNumber: number;
  panes: { id: string; identifier: string; panePosition: number }[];
  paneId: string | null;
  panePosition: number | null;
};

async function findPhysicalScanTarget(client: ScanTargetClient, identifier: string): Promise<PhysicalScanTarget> {
  const [unit, pane] = await Promise.all([
    client.physicalGlassUnit.findUnique({
      where: { identifier },
      select: {
        id: true,
        identifier: true,
        unitNumber: true,
        orderItem: {
          select: {
            orderId: true,
            order: { select: { orderNumber: true, status: true, releasedAt: true } },
          },
        },
        panes: { select: { id: true, identifier: true, panePosition: true } },
      },
    }),
    client.physicalPane.findUnique({
      where: { identifier },
      select: {
        id: true,
        identifier: true,
        panePosition: true,
        physicalUnit: {
          select: {
            id: true,
            identifier: true,
            unitNumber: true,
            orderItem: {
              select: {
                orderId: true,
                order: { select: { orderNumber: true, status: true, releasedAt: true } },
              },
            },
            panes: { select: { id: true, identifier: true, panePosition: true } },
          },
        },
      },
    }),
  ]);

  if (!unit && !pane) throw new NotFoundError("No physical unit or pane matches that identifier.");
  if (unit && pane) throw new ConflictError("This identifier matches more than one physical item.");

  const resolved: PhysicalScanTarget = unit ? {
    identifier: unit.identifier,
    kind: "UNIT",
    orderId: unit.orderItem.orderId,
    orderNumber: unit.orderItem.order.orderNumber,
    orderStatus: unit.orderItem.order.status,
    releasedAt: unit.orderItem.order.releasedAt,
    unitId: unit.id,
    unitIdentifier: unit.identifier,
    unitNumber: unit.unitNumber,
    panes: unit.panes,
    paneId: null,
    panePosition: null,
  } : {
    identifier: pane!.identifier,
    kind: "PANE",
    orderId: pane!.physicalUnit.orderItem.orderId,
    orderNumber: pane!.physicalUnit.orderItem.order.orderNumber,
    orderStatus: pane!.physicalUnit.orderItem.order.status,
    releasedAt: pane!.physicalUnit.orderItem.order.releasedAt,
    unitId: pane!.physicalUnit.id,
    unitIdentifier: pane!.physicalUnit.identifier,
    unitNumber: pane!.physicalUnit.unitNumber,
    panes: pane!.physicalUnit.panes,
    paneId: pane!.id,
    panePosition: pane!.panePosition,
  };

  if (!resolved.releasedAt) throw new ConflictError("Only released orders have production scans.");
  if (resolved.orderStatus === "CANCELLED") throw new ConflictError("Cancelled orders cannot be scanned.");
  return resolved;
}

function scanTargetWhere(target: PhysicalScanTarget): Prisma.ProductionChecklistTaskWhereInput {
  return {
    checklistStep: { orderId: target.orderId },
    OR: target.kind === "UNIT"
      ? [
          { physicalUnitId: target.unitId },
          { physicalPaneId: { in: target.panes.map(({ id }) => id) } },
        ]
      : [{ physicalPaneId: target.paneId! }],
  };
}

function previousTasksFor(
  task: {
    physicalPaneId: string | null;
    physicalUnitId: string | null;
    checklistStep: { sortOrder: number };
  },
  tasks: Array<{
    id: string;
    status: "PENDING" | "RECEIVED" | "STAGED" | "IN_PROGRESS" | "READY";
    physicalPaneId: string | null;
    physicalUnitId: string | null;
    checklistStep: { sortOrder: number; departmentId: string };
  }>,
  paneIds: Set<string>,
) {
  return tasks.filter((candidate) => {
    if (candidate.checklistStep.sortOrder >= task.checklistStep.sortOrder) return false;
    if (task.physicalPaneId) return candidate.physicalPaneId === task.physicalPaneId;
    return candidate.physicalUnitId === task.physicalUnitId
      || (candidate.physicalPaneId !== null && paneIds.has(candidate.physicalPaneId));
  });
}

function departmentsForImmediatelyPreviousTasks(
  previousTasks: Array<{ checklistStep: { sortOrder: number; departmentId: string } }>,
) {
  const previousSortOrder = previousTasks.reduce(
    (latestSortOrder, { checklistStep }) => Math.max(latestSortOrder, checklistStep.sortOrder),
    Number.NEGATIVE_INFINITY,
  );
  return new Set(previousTasks
    .filter(({ checklistStep }) => checklistStep.sortOrder === previousSortOrder)
    .map(({ checklistStep }) => checklistStep.departmentId));
}

function writeEvent(response: Response, orderId: string) {
  if (response.destroyed || response.writableEnded) return;
  response.write(`event: production-scan\ndata: ${orderId}\n\n`);
}

export const productionScansRouter = Router();

productionScansRouter.get("/events", (request, response) => {
  const connectedStaff = response.locals.staff;
  if (!connectedStaff) {
    response.status(401).end();
    return;
  }
  response.set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  response.flushHeaders();
  response.write("retry: 3000\n\n");

  const unsubscribe = productionScanEventHub.subscribe(({ orderId }) => writeEvent(response, orderId));
  const heartbeat = setInterval(() => {
    if (!response.destroyed && !response.writableEnded) response.write(": keep-alive\n\n");
  }, 25_000);
  const sessionCheck = setInterval(() => {
    void resolveStaffSession(request).then((staff) => {
      if (staff?.id === connectedStaff.id || response.destroyed || response.writableEnded) return;
      response.write("event: session-expired\ndata: {}\n\n");
      response.end();
    }).catch((error: unknown) => {
      console.error("Could not verify a production scan event stream session:", error);
      response.end();
    });
  }, 60_000);
  heartbeat.unref();
  sessionCheck.unref();
  response.on("close", () => {
    clearInterval(heartbeat);
    clearInterval(sessionCheck);
    unsubscribe();
  });
});

productionScansRouter.get("/lookup", async (request, response, next) => {
  try {
    const identifier = scanIdentifierSchema.parse(request.query.identifier);
    const staff = response.locals.staff;
    if (!staff) throw new ConflictError("Sign in to continue.");

    const target = await findPhysicalScanTarget(prisma, identifier);
    const tasks = await prisma.productionChecklistTask.findMany({
      where: scanTargetWhere(target),
      orderBy: [{ checklistStep: { sortOrder: "asc" } }, { createdAt: "asc" }],
      select: {
        id: true,
        status: true,
        detailSnapshot: true,
        physicalPaneId: true,
        physicalUnitId: true,
        physicalPane: { select: { identifier: true, panePosition: true } },
        physicalUnit: { select: { identifier: true, unitNumber: true } },
        checklistStep: {
          select: {
            id: true,
            stepCodeSnapshot: true,
            nameSnapshot: true,
            scopeSnapshot: true,
            departmentId: true,
            departmentNameSnapshot: true,
            sortOrder: true,
          },
        },
        scanEvents: {
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            action: true,
            scannedIdentifier: true,
            staffNameSnapshot: true,
            createdAt: true,
          },
        },
      },
    });
    const staffDepartments = await prisma.staffDepartment.findMany({
      where: { staffId: staff.id },
      select: { departmentId: true },
    });
    const assignedDepartmentIds = new Set(staffDepartments.map(({ departmentId }) => departmentId));
    const paneIds = new Set(target.panes.map(({ id }) => id));

    response.json({
      orderId: target.orderId,
      orderNumber: target.orderNumber,
      identifier: target.identifier,
      kind: target.kind,
      unitIdentifier: target.unitIdentifier,
      unitNumber: target.unitNumber,
      panePosition: target.panePosition,
      tasks: tasks.map((task) => {
        const previousTasks = previousTasksFor(task, tasks, paneIds);
        const assignedToDepartment = canUpdateProductionDepartment(staff.role, task.checklistStep.departmentId, assignedDepartmentIds);
        const previousDepartmentIds = departmentsForImmediatelyPreviousTasks(previousTasks);
        const previousWorkReady = previousTasks.length > 0
          && previousTasks.every(({ status }) => status === "READY");
        const canStageForNextDepartment = task.status === "PENDING"
          && previousTasks.length > 0
          && [...previousDepartmentIds].some((departmentId) => (
            canUpdateProductionDepartment(staff.role, departmentId, assignedDepartmentIds)
          ));
        return {
          ...task,
          targetIdentifier: task.physicalPane?.identifier ?? task.physicalUnit?.identifier ?? "",
          targetLabel: task.physicalPane
            ? `Pane ${task.physicalPane.panePosition}`
            : `Unit ${task.physicalUnit?.unitNumber ?? target.unitNumber}`,
          canUpdate: assignedToDepartment,
          canStageForNextDepartment,
          waitingForPreviousWork: previousTasks.some(({ status }) => status !== "READY"),
          availableActions: assignedToDepartment
            ? availableProductionScanActions(
                task.status,
                previousTasks.map(({ status }) => status),
                task.scanEvents[0]?.action ?? null,
              )
            : [],
        };
      }),
    });
  } catch (error) {
    next(error);
  }
});

productionScansRouter.post("/", async (request, response, next) => {
  try {
    const input = productionScanSchema.parse(request.body);
    const staff = response.locals.staff;
    if (!staff) throw new ConflictError("Sign in to continue.");

    const target = await findPhysicalScanTarget(prisma, input.identifier);
    const taskOrder = await prisma.productionChecklistTask.findUnique({
      where: { id: input.taskId },
      select: { checklistStep: { select: { orderId: true } } },
    });
    if (!taskOrder) throw new NotFoundError("Production checklist task not found.");
    if (taskOrder.checklistStep.orderId !== target.orderId) {
      throw new ConflictError("The scanned item and checklist task belong to different orders.");
    }

    const scanEvent = await prisma.$transaction(async (transaction) => {
      const order = await lockOrder(transaction, target.orderId);
      if (!order) throw new NotFoundError("Order not found.");
      if (!order.releasedAt) throw new ConflictError("Only released orders have production scans.");
      if (order.status === "CANCELLED") throw new ConflictError("Cancelled orders cannot be scanned.");

      const task = await transaction.productionChecklistTask.findUnique({
        where: { id: input.taskId },
        select: {
          id: true,
          status: true,
          startedAt: true,
          physicalPaneId: true,
          physicalUnitId: true,
          checklistStep: { select: { orderId: true, departmentId: true, sortOrder: true } },
        },
      });
      if (!task || task.checklistStep.orderId !== order.id) {
        throw new NotFoundError("Production checklist task not found.");
      }

      const matchesScannedTarget = target.kind === "PANE"
        ? task.physicalPaneId === target.paneId
        : task.physicalUnitId === target.unitId
          || (task.physicalPaneId !== null && target.panes.some(({ id }) => id === task.physicalPaneId));
      if (!matchesScannedTarget) {
        throw new ConflictError("The checklist task does not belong to the scanned physical item.");
      }

      const previousTaskWhere: Prisma.ProductionChecklistTaskWhereInput = {
        checklistStep: {
          orderId: order.id,
          sortOrder: { lt: task.checklistStep.sortOrder },
        },
        OR: task.physicalPaneId
          ? [{ physicalPaneId: task.physicalPaneId }]
          : [
              { physicalUnitId: task.physicalUnitId },
              { physicalPaneId: { in: target.panes.map(({ id }) => id) } },
            ],
      };
      const previousTasks = await transaction.productionChecklistTask.findMany({
        where: previousTaskWhere,
        select: {
          status: true,
          checklistStep: { select: { sortOrder: true, departmentId: true } },
        },
      });
      const previousDepartmentIds = [...departmentsForImmediatelyPreviousTasks(previousTasks)];
      if (staff.role === "PRODUCTION_STAFF") {
        const authorizedDepartmentIds = input.action === "STAGED_FOR_NEXT_DEPARTMENT"
          ? previousDepartmentIds
          : [task.checklistStep.departmentId];
        const assignment = await transaction.staffDepartment.findFirst({
          where: { staffId: staff.id, departmentId: { in: authorizedDepartmentIds } },
          select: { staffId: true },
        });
        if (!assignment) {
          throw new ConflictError(input.action === "STAGED_FOR_NEXT_DEPARTMENT"
            ? "Your account is not assigned to the previous production department."
            : "Your account is not assigned to this production department.");
        }
      }

      const latestEvent = await transaction.productionScanEvent.findFirst({
        where: { taskId: task.id },
        orderBy: { createdAt: "desc" },
        select: { action: true },
      });
      assertProductionScanAction(
        task.status,
        input.action,
        previousTasks.map(({ status }) => status),
        latestEvent?.action ?? null,
      );

      const now = new Date();
      await transaction.productionChecklistTask.update({
        where: { id: task.id },
        data: {
          status: input.action === "STAGED_FOR_NEXT_DEPARTMENT" ? "STAGED" : input.action,
          startedAt: task.startedAt ?? now,
        },
      });
      return transaction.productionScanEvent.create({
        data: {
          taskId: task.id,
          staffId: staff.id,
          action: input.action,
          scannedIdentifier: input.identifier,
          staffNameSnapshot: staff.displayName,
        },
        select: {
          id: true,
          action: true,
          scannedIdentifier: true,
          staffNameSnapshot: true,
          createdAt: true,
        },
      });
    });

    productionScanEventHub.publish({ orderId: target.orderId });
    response.status(201).json({ orderId: target.orderId, event: scanEvent });
  } catch (error) {
    next(error);
  }
});
