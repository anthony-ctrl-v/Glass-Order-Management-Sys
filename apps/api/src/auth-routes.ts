import { Router } from "express";
import { prisma } from "./db.js";
import {
  clearSessionCookie,
  createStaffSession,
  currentSessionTokenHash,
  resolveStaffSession,
  revokeStaffSession,
  setSessionCookie,
} from "./auth.js";
import { changePasswordSchema, staffLoginSchema } from "./validation.js";
import { hashPassword, verifyPassword } from "./staff-security.js";

export const authRouter = Router();

const dummyPasswordHash = [
  "scrypt",
  32_768,
  8,
  1,
  Buffer.alloc(16).toString("base64url"),
  Buffer.alloc(64).toString("base64url"),
].join("$");

authRouter.get("/session", async (request, response, next) => {
  try {
    const staff = await resolveStaffSession(request);
    if (!staff) clearSessionCookie(response);
    response.json({ user: staff });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/login", async (request, response, next) => {
  try {
    const input = staffLoginSchema.parse(request.body);
    const staff = await prisma.staff.findUnique({ where: { username: input.username } });
    const passwordMatches = await verifyPassword(input.password, staff?.passwordHash ?? dummyPasswordHash);
    if (!staff || !staff.active || !passwordMatches) {
      response.status(401).json({ error: "Invalid username or password." });
      return;
    }

    await prisma.staffSession.deleteMany({ where: { expiresAt: { lte: new Date() } } });
    const session = await createStaffSession(staff.id);
    setSessionCookie(response, session.token);
    response.json({
      user: {
        id: staff.id,
        username: staff.username,
        displayName: staff.displayName,
        role: staff.role,
        active: staff.active,
      },
      expiresAt: session.expiresAt,
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/logout", async (request, response, next) => {
  try {
    await revokeStaffSession(request);
    clearSessionCookie(response);
    response.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/change-password", async (request, response, next) => {
  try {
    const input = changePasswordSchema.parse(request.body);
    const user = await resolveStaffSession(request);
    const currentTokenHash = currentSessionTokenHash(request);
    if (!user || !currentTokenHash) {
      clearSessionCookie(response);
      response.status(401).json({ error: "Sign in to continue." });
      return;
    }

    const staff = await prisma.staff.findUnique({
      where: { id: user.id },
      select: { passwordHash: true, active: true },
    });
    if (!staff?.active) {
      clearSessionCookie(response);
      response.status(401).json({ error: "Sign in to continue." });
      return;
    }
    if (!(await verifyPassword(input.currentPassword, staff.passwordHash))) {
      response.status(400).json({ error: "Current password is incorrect." });
      return;
    }

    const passwordHash = await hashPassword(input.newPassword);
    const updated = await prisma.$transaction(async (transaction) => {
      const result = await transaction.staff.updateMany({
        where: { id: user.id, passwordHash: staff.passwordHash, active: true },
        data: { passwordHash },
      });
      if (result.count !== 1) return false;

      await transaction.staffSession.deleteMany({
        where: { staffId: user.id, tokenHash: { not: currentTokenHash } },
      });
      return true;
    });

    if (!updated) {
      response.status(409).json({ error: "The account changed while updating the password. Sign in and try again." });
      return;
    }
    response.json({ ok: true });
  } catch (error) {
    next(error);
  }
});
