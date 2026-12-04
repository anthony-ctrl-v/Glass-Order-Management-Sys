import { randomUUID } from "node:crypto";
import { Router } from "express";
import { requireRoles } from "./auth.js";
import { prisma } from "./db.js";
import { ConflictError, NotFoundError } from "./errors.js";
import {
  createDepartmentSchema,
  createProductionStepSchema,
  updateDepartmentSchema,
  updateProductionStepSchema,
} from "./validation.js";

export const productionSetupRouter = Router();

productionSetupRouter.use(requireRoles("ADMINISTRATOR", "SUPERVISOR"));

productionSetupRouter.get("/departments", async (_request, response, next) => {
  try {
    const departments = await prisma.department.findMany({ orderBy: { name: "asc" } });
    response.json(departments);
  } catch (error) {
    next(error);
  }
});

productionSetupRouter.post("/departments", async (request, response, next) => {
  try {
    const input = createDepartmentSchema.parse(request.body);
    const department = await prisma.department.create({ data: input });
    response.status(201).json(department);
  } catch (error) {
    next(error);
  }
});

productionSetupRouter.patch("/departments/:id", async (request, response, next) => {
  try {
    const input = updateDepartmentSchema.parse(request.body);
    const existing = await prisma.department.findUnique({ where: { id: request.params.id } });
    if (!existing) throw new NotFoundError("Department not found.");
    const department = await prisma.department.update({
      where: { id: existing.id },
      data: input,
    });
    response.json(department);
  } catch (error) {
    next(error);
  }
});

productionSetupRouter.delete("/departments/:id", async (request, response, next) => {
  try {
    const department = await prisma.department.findUnique({
      where: { id: request.params.id },
      include: { _count: { select: { staffAssignments: true, productionSteps: true, checklistSteps: true } } },
    });
    if (!department) throw new NotFoundError("Department not found.");
    if (
      department._count.staffAssignments > 0
      || department._count.productionSteps > 0
      || department._count.checklistSteps > 0
    ) {
      throw new ConflictError("Reassign staff, production steps, and checklist steps before deleting this department.");
    }

    await prisma.department.delete({ where: { id: department.id } });
    response.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

productionSetupRouter.get("/steps", async (_request, response, next) => {
  try {
    const steps = await prisma.productionStepType.findMany({
      include: { defaultDepartment: true },
      orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
    });
    response.json(steps);
  } catch (error) {
    next(error);
  }
});

productionSetupRouter.post("/steps", async (request, response, next) => {
  try {
    const input = createProductionStepSchema.parse(request.body);
    const department = await prisma.department.findUnique({ where: { id: input.defaultDepartmentId } });
    if (!department) throw new NotFoundError("Default department not found.");

    const step = await prisma.$transaction(async (transaction) => {
      let sortOrder = 1;
      if (input.afterStepId) {
        const afterStep = await transaction.productionStepType.findUnique({
          where: { id: input.afterStepId },
          select: { sortOrder: true },
        });
        if (!afterStep) throw new NotFoundError("Positioning step not found.");
        sortOrder = afterStep.sortOrder + 1;
      }

      await transaction.productionStepType.updateMany({
        where: { sortOrder: { gte: sortOrder } },
        data: { sortOrder: { increment: 1 } },
      });
      return transaction.productionStepType.create({
        data: {
          code: `CUSTOM_${randomUUID().replaceAll("-", "").toUpperCase()}`,
          name: input.name,
          defaultDepartmentId: input.defaultDepartmentId,
          delayTargetWorkdays: input.delayTargetWorkdays,
          sortOrder,
        },
        include: { defaultDepartment: true },
      });
    });

    response.status(201).json(step);
  } catch (error) {
    next(error);
  }
});

productionSetupRouter.patch("/steps/:id", async (request, response, next) => {
  try {
    const input = updateProductionStepSchema.parse(request.body);
    const existing = await prisma.productionStepType.findUnique({ where: { id: request.params.id } });
    if (!existing) throw new NotFoundError("Production step not found.");

    if (input.defaultDepartmentId) {
      const department = await prisma.department.findUnique({ where: { id: input.defaultDepartmentId } });
      if (!department) throw new NotFoundError("Default department not found.");
    }

    const step = await prisma.productionStepType.update({
      where: { id: existing.id },
      data: input,
      include: { defaultDepartment: true },
    });
    response.json(step);
  } catch (error) {
    next(error);
  }
});
