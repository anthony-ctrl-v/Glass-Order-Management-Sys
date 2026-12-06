import { Prisma } from "@prisma/client";
import { Router } from "express";
import { requireRoles } from "./auth.js";
import { prisma } from "./db.js";
import { ConflictError, NotFoundError } from "./errors.js";
import { buildChecklistForOrder } from "./checklist-generation.js";
import {
  assertChecklistContentCanBeEdited,
  assertChecklistStepDepartmentCanBeChanged,
  assertChecklistTaskIsUnstarted,
  assertTargetMatchesChecklistScope,
} from "./checklist-edit-rules.js";
import { assertChecklistCanBeReordered } from "./checklist-ordering.js";
import { glassUnitInclude, saveGlassUnitForOrderItem } from "./glass-specifications.js";
import { lockOrder } from "./order-lock.js";
import {
  assertOrderCanBeReleased,
  assertOrderNotReleased,
  buildPhysicalUnitSeeds,
  physicalUnitTrackingSelect,
} from "./physical-tracking.js";
import { serializeOrder } from "./serializers.js";
import {
  checklistContentChangeSchema,
  createOrderSchema,
  reorderChecklistSchema,
  updateOrderItemSchema,
  updateOrderSchema,
} from "./validation.js";

export const ordersRouter = Router();

ordersRouter.post("/:id/checklist-changes", requireRoles("ADMINISTRATOR", "SUPERVISOR"), async (request, response, next) => {
  try {
    const staff = response.locals.staff;
    if (!staff) {
      response.status(401).json({ error: "Sign in to continue." });
      return;
    }

    const input = checklistContentChangeSchema.parse(request.body);
    const orderId = request.params.id;
    if (typeof orderId !== "string") throw new NotFoundError("Order not found.");
    const result = await prisma.$transaction(async (transaction) => {
      const order = await lockOrder(transaction, orderId);
      if (!order) throw new NotFoundError("Order not found.");
      assertChecklistContentCanBeEdited(order);

      switch (input.action.type) {
        case "UPDATE_TASK_DETAIL": {
          const task = await transaction.productionChecklistTask.findFirst({
            where: {
              id: input.action.taskId,
              checklistStep: { orderId: order.id },
            },
            include: {
              checklistStep: {
                select: {
                  id: true,
                  stepCodeSnapshot: true,
                  nameSnapshot: true,
                  departmentNameSnapshot: true,
                  scopeSnapshot: true,
                },
              },
              physicalPane: { select: { identifier: true } },
              physicalUnit: { select: { identifier: true } },
              _count: { select: { scanEvents: true } },
            },
          });
          if (!task) throw new NotFoundError("Checklist task not found.");
          assertChecklistTaskIsUnstarted({
            startedAt: task.startedAt,
            status: task.status,
            scanEventCount: task._count.scanEvents,
          });
          if (task.detailSnapshot === input.action.detailSnapshot) {
            throw new ConflictError("The checklist task already has that detail.");
          }

          const targetIdentifier = task.physicalPane?.identifier ?? task.physicalUnit?.identifier ?? null;
          const beforeSnapshot = {
            taskId: task.id,
            stepCodeSnapshot: task.checklistStep.stepCodeSnapshot,
            stepName: task.checklistStep.nameSnapshot,
            departmentName: task.checklistStep.departmentNameSnapshot,
            targetIdentifier,
            detailSnapshot: task.detailSnapshot,
            status: task.status,
          } satisfies Prisma.InputJsonObject;
          const updatedTask = await transaction.productionChecklistTask.update({
            where: { id: task.id },
            data: { detailSnapshot: input.action.detailSnapshot },
          });
          const afterSnapshot = {
            ...beforeSnapshot,
            detailSnapshot: updatedTask.detailSnapshot,
          } satisfies Prisma.InputJsonObject;
          const change = await transaction.checklistContentChange.create({
            data: {
              orderId: order.id,
              staffId: staff.id,
              staffNameSnapshot: staff.displayName,
              changeType: "TASK_UPDATED",
              subjectId: task.id,
              targetLabelSnapshot: targetIdentifier ?? task.checklistStep.nameSnapshot,
              reason: input.reason,
              beforeSnapshot,
              afterSnapshot,
            },
            select: { id: true },
          });
          return change;
        }

        case "CHANGE_STEP_DEPARTMENT": {
          const step = await transaction.orderChecklistStep.findFirst({
            where: { id: input.action.stepId, orderId: order.id },
            include: {
              tasks: {
                select: {
                  startedAt: true,
                  status: true,
                  _count: { select: { scanEvents: true } },
                },
              },
            },
          });
          if (!step) throw new NotFoundError("Checklist step not found.");
          const department = await transaction.department.findUnique({
            where: { id: input.action.departmentId },
            select: { id: true, name: true },
          });
          if (!department) throw new NotFoundError("Department not found.");
          if (step.departmentId === department.id) {
            throw new ConflictError("The checklist step already uses that department.");
          }
          assertChecklistStepDepartmentCanBeChanged(step.tasks.map((task) => ({
            startedAt: task.startedAt,
            status: task.status,
            scanEventCount: task._count.scanEvents,
          })));

          const beforeSnapshot = {
            stepCodeSnapshot: step.stepCodeSnapshot,
            stepName: step.nameSnapshot,
            scope: step.scopeSnapshot,
            departmentId: step.departmentId,
            departmentName: step.departmentNameSnapshot,
          } satisfies Prisma.InputJsonObject;
          await transaction.orderChecklistStep.update({
            where: { id: step.id },
            data: {
              departmentId: department.id,
              departmentNameSnapshot: department.name,
            },
          });
          const afterSnapshot = {
            ...beforeSnapshot,
            departmentId: department.id,
            departmentName: department.name,
          } satisfies Prisma.InputJsonObject;
          const change = await transaction.checklistContentChange.create({
            data: {
              orderId: order.id,
              staffId: staff.id,
              staffNameSnapshot: staff.displayName,
              changeType: "DEPARTMENT_CHANGED",
              subjectId: step.id,
              targetLabelSnapshot: step.nameSnapshot,
              reason: input.reason,
              beforeSnapshot,
              afterSnapshot,
            },
            select: { id: true },
          });
          return change;
        }

        case "ADD_TASK": {
          const step = await transaction.orderChecklistStep.findFirst({
            where: { id: input.action.stepId, orderId: order.id },
            select: {
              id: true,
              stepCodeSnapshot: true,
              nameSnapshot: true,
              scopeSnapshot: true,
              departmentId: true,
              departmentNameSnapshot: true,
            },
          });
          if (!step) throw new NotFoundError("Checklist step not found.");
          assertTargetMatchesChecklistScope(step.scopeSnapshot, input.action.targetKind);

          let targetIdentifier: string;
          let targetLabel: string;
          let taskData: { physicalPaneId: string | null; physicalUnitId: string | null };
          if (input.action.targetKind === "PANE") {
            const pane = await transaction.physicalPane.findFirst({
              where: {
                id: input.action.targetId,
                physicalUnit: { orderItem: { orderId: order.id } },
              },
              select: {
                id: true,
                identifier: true,
                panePosition: true,
                physicalUnit: {
                  select: {
                    unitNumber: true,
                    orderItem: { select: { lineNumber: true } },
                  },
                },
              },
            });
            if (!pane) throw new NotFoundError("Pane not found for this order.");
            targetIdentifier = pane.identifier;
            targetLabel = `Line ${pane.physicalUnit.orderItem.lineNumber} · Unit ${pane.physicalUnit.unitNumber} · Pane ${pane.panePosition}`;
            taskData = { physicalPaneId: pane.id, physicalUnitId: null };
          } else {
            const unit = await transaction.physicalGlassUnit.findFirst({
              where: {
                id: input.action.targetId,
                orderItem: { orderId: order.id },
              },
              select: {
                id: true,
                identifier: true,
                unitNumber: true,
                orderItem: { select: { lineNumber: true } },
              },
            });
            if (!unit) throw new NotFoundError("Unit not found for this order.");
            targetIdentifier = unit.identifier;
            targetLabel = `Line ${unit.orderItem.lineNumber} · Unit ${unit.unitNumber}`;
            taskData = { physicalPaneId: null, physicalUnitId: unit.id };
          }

          const task = await transaction.productionChecklistTask.create({
            data: {
              orderChecklistStepId: step.id,
              ...taskData,
              detailSnapshot: input.action.detailSnapshot ?? null,
            },
            select: { id: true, detailSnapshot: true, status: true },
          });
          const afterSnapshot = {
            taskId: task.id,
            stepCodeSnapshot: step.stepCodeSnapshot,
            stepName: step.nameSnapshot,
            departmentName: step.departmentNameSnapshot,
            targetIdentifier,
            detailSnapshot: task.detailSnapshot,
            status: task.status,
          } satisfies Prisma.InputJsonObject;
          const change = await transaction.checklistContentChange.create({
            data: {
              orderId: order.id,
              staffId: staff.id,
              staffNameSnapshot: staff.displayName,
              changeType: "TASK_ADDED",
              subjectId: task.id,
              targetLabelSnapshot: targetLabel,
              reason: input.reason,
              afterSnapshot,
            },
            select: { id: true },
          });
          return change;
        }

        case "REMOVE_TASK": {
          const task = await transaction.productionChecklistTask.findFirst({
            where: {
              id: input.action.taskId,
              checklistStep: { orderId: order.id },
            },
            include: {
              checklistStep: {
                select: {
                  stepCodeSnapshot: true,
                  nameSnapshot: true,
                  departmentNameSnapshot: true,
                },
              },
              physicalPane: { select: { identifier: true } },
              physicalUnit: { select: { identifier: true } },
              _count: { select: { scanEvents: true } },
            },
          });
          if (!task) throw new NotFoundError("Checklist task not found.");
          assertChecklistTaskIsUnstarted({
            startedAt: task.startedAt,
            status: task.status,
            scanEventCount: task._count.scanEvents,
          });

          const targetIdentifier = task.physicalPane?.identifier ?? task.physicalUnit?.identifier ?? null;
          const beforeSnapshot = {
            taskId: task.id,
            stepCodeSnapshot: task.checklistStep.stepCodeSnapshot,
            stepName: task.checklistStep.nameSnapshot,
            departmentName: task.checklistStep.departmentNameSnapshot,
            targetIdentifier,
            detailSnapshot: task.detailSnapshot,
            status: task.status,
          } satisfies Prisma.InputJsonObject;
          await transaction.productionChecklistTask.delete({ where: { id: task.id } });
          const change = await transaction.checklistContentChange.create({
            data: {
              orderId: order.id,
              staffId: staff.id,
              staffNameSnapshot: staff.displayName,
              changeType: "TASK_REMOVED",
              subjectId: task.id,
              targetLabelSnapshot: targetIdentifier ?? task.checklistStep.nameSnapshot,
              reason: input.reason,
              beforeSnapshot,
            },
            select: { id: true },
          });
          return change;
        }
      }
    });

    response.status(201).json({ ok: true, changeId: result.id });
  } catch (error) {
    next(error);
  }
});

ordersRouter.use((request, response, next) => {
  if (request.method === "GET") {
    next();
    return;
  }
  requireRoles("ADMINISTRATOR")(request, response, next);
});

const orderInclude = {
  items: { orderBy: { lineNumber: "asc" as const }, include: { glassUnit: { include: glassUnitInclude } } },
  customer: true,
} as const;

ordersRouter.get("/", async (_request, response, next) => {
  try {
    const orders = await prisma.order.findMany({
      include: orderInclude,
      orderBy: { createdAt: "desc" },
    });
    response.json(orders.map(serializeOrder));
  } catch (error) {
    next(error);
  }
});

ordersRouter.get("/:id/physical-tracking", async (request, response, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: request.params.id },
      select: {
        status: true,
        releasedAt: true,
        items: {
          orderBy: { lineNumber: "asc" },
          select: {
            id: true,
            lineNumber: true,
            description: true,
            physicalUnits: physicalUnitTrackingSelect,
          },
        },
        checklistSteps: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            stepCodeSnapshot: true,
            nameSnapshot: true,
            scopeSnapshot: true,
            departmentId: true,
            departmentNameSnapshot: true,
            delayTargetWorkdays: true,
            sortOrder: true,
            _count: { select: { tasks: true } },
          },
        },
        checklistChanges: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            changeType: true,
            subjectId: true,
            targetLabelSnapshot: true,
            reason: true,
            staffNameSnapshot: true,
            beforeSnapshot: true,
            afterSnapshot: true,
            createdAt: true,
          },
        },
      },
    });
    if (!order) throw new NotFoundError("Order not found.");
    const startedTask = await prisma.productionChecklistTask.findFirst({
      where: {
        startedAt: { not: null },
        checklistStep: { orderId: request.params.id },
      },
      select: { id: true },
    });
    response.json({
      items: order.items,
      departments: await prisma.department.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      checklistSteps: order.checklistSteps.map(({ _count, ...step }) => ({
        ...step,
        taskCount: _count.tasks,
      })),
      checklistChanges: order.checklistChanges,
      canReorderChecklist: Boolean(order.releasedAt)
        && order.status !== "CANCELLED"
        && order.checklistSteps.length > 0
        && !startedTask,
    });
  } catch (error) {
    next(error);
  }
});

ordersRouter.put("/:id/checklist/order", async (request, response, next) => {
  try {
    const { stepIds, reason } = reorderChecklistSchema.parse(request.body);
    const staff = response.locals.staff;
    if (!staff) {
      response.status(401).json({ error: "Sign in to continue." });
      return;
    }
    await prisma.$transaction(async (transaction) => {
      const order = await lockOrder(transaction, request.params.id);
      if (!order) throw new NotFoundError("Order not found.");
      const checklistSteps = await transaction.orderChecklistStep.findMany({
        where: { orderId: order.id },
        select: {
          id: true,
          sortOrder: true,
          stepCodeSnapshot: true,
          nameSnapshot: true,
          scopeSnapshot: true,
          departmentNameSnapshot: true,
        },
        orderBy: { sortOrder: "asc" },
      });
      const startedTask = await transaction.productionChecklistTask.findFirst({
        where: {
          startedAt: { not: null },
          checklistStep: { orderId: order.id },
        },
        select: { id: true },
      });
      assertChecklistCanBeReordered({
        status: order.status,
        releasedAt: order.releasedAt,
        hasStarted: Boolean(startedTask),
        currentSteps: checklistSteps,
        requestedStepIds: stepIds,
      });
      if (stepIds.every((id, index) => checklistSteps[index]?.id === id)) {
        throw new ConflictError("The checklist workflow already has that order.");
      }

      const stepById = new Map(checklistSteps.map((step) => [step.id, step]));
      const beforeSnapshot = {
        steps: checklistSteps.map((step) => ({
          stepId: step.id,
          code: step.stepCodeSnapshot,
          name: step.nameSnapshot,
          scope: step.scopeSnapshot,
          department: step.departmentNameSnapshot,
        })),
      } satisfies Prisma.InputJsonObject;
      const afterSnapshot = {
        steps: stepIds.map((id) => {
          const step = stepById.get(id);
          if (!step) throw new ConflictError("The checklist workflow contains an unknown step.");
          return {
            stepId: step.id,
            code: step.stepCodeSnapshot,
            name: step.nameSnapshot,
            scope: step.scopeSnapshot,
            department: step.departmentNameSnapshot,
          };
        }),
      } satisfies Prisma.InputJsonObject;

      await transaction.orderChecklistStep.updateMany({
        where: { orderId: order.id },
        data: { sortOrder: { increment: checklistSteps.length } },
      });
      for (const [index, id] of stepIds.entries()) {
        await transaction.orderChecklistStep.update({
          where: { id },
          data: { sortOrder: index + 1 },
        });
      }
      await transaction.checklistContentChange.create({
        data: {
          orderId: order.id,
          staffId: staff.id,
          staffNameSnapshot: staff.displayName,
          changeType: "WORKFLOW_REORDERED",
          subjectId: order.id,
          targetLabelSnapshot: "Checklist workflow",
          reason,
          beforeSnapshot,
          afterSnapshot,
        },
      });
    });
    response.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

ordersRouter.get("/:id", async (request, response, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: request.params.id },
      include: orderInclude,
    });
    if (!order) {
      response.status(404).json({ error: "Order not found." });
      return;
    }
    response.json(serializeOrder(order));
  } catch (error) {
    next(error);
  }
});

ordersRouter.post("/", async (request, response, next) => {
  try {
    const input = createOrderSchema.parse(request.body);
    const order = await prisma.$transaction(async (transaction) => {
      const customer = await transaction.customer.findUnique({
        where: { id: input.customerId },
        include: { contact: true },
      });
      if (!customer) {
        throw new NotFoundError("Customer not found.");
      }

      const data: Prisma.OrderCreateInput = {
        status: input.status,
        dueDate: input.dueDate ? new Date(`${input.dueDate}T00:00:00.000Z`) : null,
        customer: { connect: { id: customer.id } },
        billingAddressLine1: input.billingAddress?.line1 ?? customer.billingAddressLine1,
        billingAddressLine2: input.billingAddress?.line2 ?? customer.billingAddressLine2,
        billingCity: input.billingAddress?.city ?? customer.billingCity,
        billingRegion: input.billingAddress?.region ?? customer.billingRegion,
        billingPostalCode: input.billingAddress?.postalCode ?? customer.billingPostalCode,
        billingCountry: input.billingAddress?.country ?? customer.billingCountry,
        shippingAddressLine1: input.shippingAddress?.line1 ?? customer.shippingAddressLine1,
        shippingAddressLine2: input.shippingAddress?.line2 ?? customer.shippingAddressLine2,
        shippingCity: input.shippingAddress?.city ?? customer.shippingCity,
        shippingRegion: input.shippingAddress?.region ?? customer.shippingRegion,
        shippingPostalCode: input.shippingAddress?.postalCode ?? customer.shippingPostalCode,
        shippingCountry: input.shippingAddress?.country ?? customer.shippingCountry,
        shippingContactName: input.shippingContact?.name ?? customer.contact?.name ?? null,
        shippingContactPhone: input.shippingContact?.phone ?? customer.contact?.phone ?? null,
        shippingContactEmail: input.shippingContact?.email ?? customer.contact?.email ?? null,
        items: {
          create: input.items.map((item, index) => ({
            lineNumber: index + 1,
            description: item.description,
            quantity: item.quantity,
            unitPrice: new Prisma.Decimal(item.unitPrice),
          })),
        },
      };

      const createdOrder = await transaction.order.create({ data, include: orderInclude });
      for (const [index, orderItem] of createdOrder.items.entries()) {
        const itemInput = input.items[index];
        if (!itemInput) throw new Error("Order items do not match their glass specifications.");
        await saveGlassUnitForOrderItem(transaction, orderItem.id, itemInput.glassUnit);
      }
      return transaction.order.findUniqueOrThrow({
        where: { id: createdOrder.id },
        include: orderInclude,
      });
    });
    response.status(201).json(serializeOrder(order));
  } catch (error) {
    next(error);
  }
});

ordersRouter.post("/:id/release", async (request, response, next) => {
  try {
    const order = await prisma.$transaction(async (transaction) => {
      const lockedOrder = await lockOrder(transaction, request.params.id);
      if (!lockedOrder) throw new NotFoundError("Order not found.");
      assertOrderCanBeReleased(lockedOrder);

      const orderToRelease = await transaction.order.findUnique({
        where: { id: request.params.id },
        include: orderInclude,
      });
      if (!orderToRelease) throw new NotFoundError("Order not found.");

      const unitSeeds = buildPhysicalUnitSeeds(orderToRelease.orderNumber, orderToRelease.items);
      const productionSteps = await transaction.productionStepType.findMany({
        include: { defaultDepartment: true },
        orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
      });
      await transaction.order.update({
        where: { id: orderToRelease.id },
        data: { releasedAt: new Date() },
      });

      const createdUnits = await transaction.physicalGlassUnit.createManyAndReturn({
        data: unitSeeds.map(({ panes: _panes, ...unit }) => unit),
        select: { id: true, orderItemId: true, unitNumber: true },
      });
      const unitsByKey = new Map(createdUnits.map((unit) => [
        `${unit.orderItemId}:${unit.unitNumber}`,
        unit,
      ]));
      const paneRecords = unitSeeds.flatMap((unitSeed) => {
        const unit = unitsByKey.get(`${unitSeed.orderItemId}:${unitSeed.unitNumber}`);
        if (!unit) throw new Error("A released physical unit was not returned by the database.");
        return unitSeed.panes.map((pane) => ({
          physicalUnitId: unit.id,
          ...pane,
        }));
      });
      const createdPanes = await transaction.physicalPane.createManyAndReturn({
        data: paneRecords,
        select: {
          id: true,
          physicalUnitId: true,
          paneSpecificationId: true,
          panePosition: true,
        },
      });
      const checklist = buildChecklistForOrder(
        productionSteps,
        orderToRelease.items,
        createdUnits.map((unit) => ({
          ...unit,
          panes: createdPanes.filter((pane) => pane.physicalUnitId === unit.id),
        })),
      );
      const checklistSteps = await transaction.orderChecklistStep.createManyAndReturn({
        data: checklist.steps.map((step) => ({ ...step, orderId: orderToRelease.id })),
        select: { id: true, productionStepTypeId: true },
      });
      const stepIdByTypeId = new Map(checklistSteps.map((step) => [step.productionStepTypeId, step.id]));
      await transaction.productionChecklistTask.createMany({
        data: checklist.tasks.map((task) => {
          const orderChecklistStepId = stepIdByTypeId.get(task.productionStepTypeId);
          if (!orderChecklistStepId) throw new Error("A generated task does not have an order checklist step.");
          const { productionStepTypeId: _productionStepTypeId, ...taskData } = task;
          return { ...taskData, orderChecklistStepId };
        }),
      });

      return transaction.order.findUniqueOrThrow({
        where: { id: orderToRelease.id },
        include: orderInclude,
      });
    });
    response.json(serializeOrder(order));
  } catch (error) {
    next(error);
  }
});

ordersRouter.patch("/:id/items/:itemId", async (request, response, next) => {
  try {
    const input = updateOrderItemSchema.parse(request.body);
    const updatedItem = await prisma.$transaction(async (transaction) => {
      const order = await lockOrder(transaction, request.params.id);
      if (!order) throw new NotFoundError("Order not found.");
      const orderItem = await transaction.orderItem.findFirst({
        where: { id: request.params.itemId, orderId: request.params.id },
        select: { id: true },
      });
      if (!orderItem) throw new NotFoundError("Order item not found.");
      if (order.status === "CANCELLED") {
        throw new ConflictError("Items on cancelled orders cannot be edited.");
      }
      assertOrderNotReleased(order);

      return transaction.orderItem.update({
        where: { id: orderItem.id },
        data: {
          quantity: input.quantity,
          unitPrice: new Prisma.Decimal(input.unitPrice),
        },
      });
    });
    response.json({
      ...updatedItem,
      unitPrice: updatedItem.unitPrice.toFixed(2),
      lineTotal: updatedItem.unitPrice.mul(updatedItem.quantity).toFixed(2),
    });
  } catch (error) {
    next(error);
  }
});

ordersRouter.patch("/:id", async (request, response, next) => {
  try {
    const input = updateOrderSchema.parse(request.body);
    const order = await prisma.$transaction(async (transaction) => {
      const lockedOrder = await lockOrder(transaction, request.params.id);
      if (!lockedOrder) throw new NotFoundError("Order not found.");
      const hasContentChanges = input.dueDate !== undefined
        || input.billingAddress !== undefined
        || input.shippingAddress !== undefined
        || input.shippingContact !== undefined;
      if (lockedOrder.releasedAt && hasContentChanges) {
        assertOrderNotReleased(lockedOrder);
      }
      if (
        lockedOrder.releasedAt
        && input.status !== undefined
        && input.status !== lockedOrder.status
        && input.status !== "CANCELLED"
      ) {
        throw new ConflictError("A released order can only be cancelled.");
      }

      const data: Prisma.OrderUpdateInput = {};
      if (input.status !== undefined) data.status = input.status;
      if (input.dueDate !== undefined) {
        data.dueDate = input.dueDate ? new Date(`${input.dueDate}T00:00:00.000Z`) : null;
      }
      if (input.billingAddress) {
        data.billingAddressLine1 = input.billingAddress.line1;
        data.billingAddressLine2 = input.billingAddress.line2;
        data.billingCity = input.billingAddress.city;
        data.billingRegion = input.billingAddress.region;
        data.billingPostalCode = input.billingAddress.postalCode;
        data.billingCountry = input.billingAddress.country;
      }
      if (input.shippingAddress) {
        data.shippingAddressLine1 = input.shippingAddress.line1;
        data.shippingAddressLine2 = input.shippingAddress.line2;
        data.shippingCity = input.shippingAddress.city;
        data.shippingRegion = input.shippingAddress.region;
        data.shippingPostalCode = input.shippingAddress.postalCode;
        data.shippingCountry = input.shippingAddress.country;
      }
      if (input.shippingContact) {
        data.shippingContactName = input.shippingContact.name;
        data.shippingContactPhone = input.shippingContact.phone;
        data.shippingContactEmail = input.shippingContact.email;
      }
      return transaction.order.update({
        where: { id: request.params.id },
        data,
        include: orderInclude,
      });
    });
    response.json(serializeOrder(order));
  } catch (error) {
    next(error);
  }
});
