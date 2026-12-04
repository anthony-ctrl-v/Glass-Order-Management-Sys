import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { requireRoles } from "./auth.js";
import { prisma } from "./db.js";
import { ConflictError, NotFoundError } from "./errors.js";
import {
  createStaffSchema,
  resetStaffPasswordSchema,
  updateStaffDepartmentsSchema,
  updateStaffStatusSchema,
} from "./validation.js";
import { hashPassword } from "./staff-security.js";
import { lockStaffAccounts } from "./staff-lock.js";

export const staffRouter = Router();

const staffSummarySelect = {
  id: true,
  username: true,
  displayName: true,
  role: true,
  active: true,
  createdAt: true,
  departmentAssignments: {
    select: { department: { select: { id: true, name: true } } },
  },
} as const;

type StaffSummary = Prisma.StaffGetPayload<{ select: typeof staffSummarySelect }>;

function serializeStaff(staff: StaffSummary) {
  const { departmentAssignments, ...summary } = staff;
  return {
    ...summary,
    departments: departmentAssignments.map(({ department }) => department),
  };
}

staffRouter.use(requireRoles("ADMINISTRATOR", "SUPERVISOR"));

staffRouter.get("/", async (_request, response, next) => {
  try {
    const staff = await prisma.staff.findMany({
      select: staffSummarySelect,
      orderBy: { username: "asc" },
    });
    response.json(staff.map(serializeStaff));
  } catch (error) {
    next(error);
  }
});

staffRouter.post("/", async (request, response, next) => {
  try {
    const input = createStaffSchema.parse(request.body);
    const actor = response.locals.staff;
    if (!actor) {
      response.status(401).json({ error: "Sign in to continue." });
      return;
    }
    if (actor.role === "SUPERVISOR" && input.role === "ADMINISTRATOR") {
      response.status(403).json({ error: "Only an Administrator can create an Administrator account." });
      return;
    }

    const passwordHash = await hashPassword(input.password);
    const staff = await prisma.staff.create({
      data: {
        username: input.username,
        displayName: input.displayName,
        passwordHash,
        role: input.role,
      },
      select: staffSummarySelect,
    });
    response.status(201).json(serializeStaff(staff));
  } catch (error) {
    next(error);
  }
});

staffRouter.patch("/:id", async (request, response, next) => {
  try {
    const input = updateStaffStatusSchema.parse(request.body);
    const actor = response.locals.staff;
    if (!actor) {
      response.status(401).json({ error: "Sign in to continue." });
      return;
    }
    if (actor.id === request.params.id && !input.active) {
      response.status(409).json({ error: "Ask another Administrator or Supervisor to disable your account." });
      return;
    }

    const target = await prisma.staff.findUnique({
      where: { id: request.params.id },
      select: { id: true, role: true },
    });
    if (!target) {
      response.status(404).json({ error: "Staff account not found." });
      return;
    }
    if (actor.role === "SUPERVISOR" && target.role === "ADMINISTRATOR") {
      response.status(403).json({ error: "Supervisors cannot manage Administrator accounts." });
      return;
    }

    const result = await prisma.$transaction(async (transaction) => {
      await lockStaffAccounts(transaction);
      const current = await transaction.staff.findUnique({
        where: { id: request.params.id },
        select: { id: true, role: true, active: true },
      });
      if (!current) return { kind: "missing" as const };

      if (!input.active && current.active && current.role === "ADMINISTRATOR") {
        const activeAdministratorCount = await transaction.staff.count({
          where: { role: "ADMINISTRATOR", active: true },
        });
        if (activeAdministratorCount <= 1) return { kind: "last-administrator" as const };
      }

      const staff = await transaction.staff.update({
        where: { id: current.id },
        data: { active: input.active },
        select: staffSummarySelect,
      });
      if (!input.active) {
        await transaction.staffSession.deleteMany({ where: { staffId: current.id } });
      }
      return { kind: "updated" as const, staff };
    });

    if (result.kind === "missing") {
      response.status(404).json({ error: "Staff account not found." });
      return;
    }
    if (result.kind === "last-administrator") {
      response.status(409).json({ error: "The last active Administrator cannot be disabled." });
      return;
    }
    response.json(serializeStaff(result.staff));
  } catch (error) {
    next(error);
  }
});

staffRouter.put("/:id/departments", async (request, response, next) => {
  try {
    const input = updateStaffDepartmentsSchema.parse(request.body);
    const actor = response.locals.staff;
    if (!actor) {
      response.status(401).json({ error: "Sign in to continue." });
      return;
    }

    const target = await prisma.staff.findUnique({
      where: { id: request.params.id },
      select: { id: true, role: true },
    });
    if (!target) throw new NotFoundError("Staff account not found.");
    if (actor.role === "SUPERVISOR" && target.role === "ADMINISTRATOR") {
      response.status(403).json({ error: "Supervisors cannot manage Administrator accounts." });
      return;
    }

    const departments = await prisma.department.findMany({
      where: { id: { in: input.departmentIds } },
      select: { id: true },
    });
    if (departments.length !== input.departmentIds.length) {
      throw new NotFoundError("One or more departments were not found.");
    }

    const staff = await prisma.$transaction(async (transaction) => {
      await transaction.staffDepartment.deleteMany({ where: { staffId: target.id } });
      if (input.departmentIds.length > 0) {
        await transaction.staffDepartment.createMany({
          data: input.departmentIds.map((departmentId) => ({ staffId: target.id, departmentId })),
        });
      }
      return transaction.staff.findUnique({ where: { id: target.id }, select: staffSummarySelect });
    });
    if (!staff) throw new ConflictError("The staff account changed while assigning departments.");
    response.json(serializeStaff(staff));
  } catch (error) {
    next(error);
  }
});

staffRouter.post("/:id/reset-password", async (request, response, next) => {
  try {
    const input = resetStaffPasswordSchema.parse(request.body);
    const actor = response.locals.staff;
    if (!actor) {
      response.status(401).json({ error: "Sign in to continue." });
      return;
    }
    if (actor.id === request.params.id) {
      response.status(409).json({ error: "Ask another account manager to reset your password." });
      return;
    }

    const target = await prisma.staff.findUnique({
      where: { id: request.params.id },
      select: { id: true, role: true },
    });
    if (!target) {
      response.status(404).json({ error: "Staff account not found." });
      return;
    }
    if (actor.role === "SUPERVISOR" && target.role === "ADMINISTRATOR") {
      response.status(403).json({ error: "Supervisors cannot manage Administrator accounts." });
      return;
    }

    const passwordHash = await hashPassword(input.password);
    await prisma.$transaction([
      prisma.staff.update({ where: { id: target.id }, data: { passwordHash } }),
      prisma.staffSession.deleteMany({ where: { staffId: target.id } }),
    ]);
    response.json({ ok: true });
  } catch (error) {
    next(error);
  }
});
