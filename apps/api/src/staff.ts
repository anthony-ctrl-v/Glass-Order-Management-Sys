import { Router } from "express";
import { requireRoles } from "./auth.js";
import { prisma } from "./db.js";
import {
  createStaffSchema,
  resetStaffPasswordSchema,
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
} as const;

staffRouter.use(requireRoles("ADMINISTRATOR", "SUPERVISOR"));

staffRouter.get("/", async (_request, response, next) => {
  try {
    const staff = await prisma.staff.findMany({
      select: staffSummarySelect,
      orderBy: { username: "asc" },
    });
    response.json(staff);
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
    response.status(201).json(staff);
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
    response.json(result.staff);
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
