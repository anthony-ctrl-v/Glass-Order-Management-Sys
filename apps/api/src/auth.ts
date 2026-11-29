import { createHash, randomBytes } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";
import { prisma } from "./db.js";
import { hasAllowedRole } from "./staff-permissions.js";
import type { StaffRole } from "./validation.js";

const sessionCookieName = "goms_session";
const sessionLifetimeMs = 8 * 60 * 60 * 1000;
const sessionMaxAgeSeconds = Math.floor(sessionLifetimeMs / 1000);

export type StaffIdentity = {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
  active: boolean;
};

declare global {
  namespace Express {
    interface Locals {
      staff?: StaffIdentity;
    }
  }
}

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function currentSessionTokenHash(request: Request): string | null {
  const token = sessionTokenFromRequest(request);
  return token ? hashSessionToken(token) : null;
}

function sessionTokenFromRequest(request: Request): string | null {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return null;
  const prefix = `${sessionCookieName}=`;
  const entry = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return entry ? entry.slice(prefix.length) || null : null;
}

export function setSessionCookie(response: Response, token: string): void {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.append(
    "Set-Cookie",
    `${sessionCookieName}=${token}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${sessionMaxAgeSeconds}${secure}`,
  );
}

export function clearSessionCookie(response: Response): void {
  response.append(
    "Set-Cookie",
    `${sessionCookieName}=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`,
  );
}

export async function createStaffSession(staffId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + sessionLifetimeMs);
  await prisma.staffSession.create({
    data: {
      tokenHash: hashSessionToken(token),
      staffId,
      expiresAt,
    },
  });
  return { token, expiresAt };
}

export async function resolveStaffSession(request: Request): Promise<StaffIdentity | null> {
  const token = sessionTokenFromRequest(request);
  if (!token) return null;

  const session = await prisma.staffSession.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { staff: true },
  });
  if (!session) return null;

  if (session.expiresAt <= new Date() || !session.staff.active) {
    await prisma.staffSession.deleteMany({ where: { id: session.id } });
    return null;
  }

  return {
    id: session.staff.id,
    username: session.staff.username,
    displayName: session.staff.displayName,
    role: session.staff.role,
    active: session.staff.active,
  };
}

export async function revokeStaffSession(request: Request): Promise<void> {
  const token = sessionTokenFromRequest(request);
  if (!token) return;
  await prisma.staffSession.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
}

export const requireAuthentication: RequestHandler = async (request, response, next) => {
  try {
    const staff = await resolveStaffSession(request);
    if (!staff) {
      clearSessionCookie(response);
      response.status(401).json({ error: "Sign in to continue." });
      return;
    }
    response.locals.staff = staff;
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRoles(...roles: StaffRole[]): RequestHandler {
  return (_request, response, next) => {
    const staff = response.locals.staff;
    if (!staff) {
      response.status(401).json({ error: "Sign in to continue." });
      return;
    }
    if (!hasAllowedRole(staff.role, roles)) {
      response.status(403).json({ error: "You do not have permission to perform this action." });
      return;
    }
    next();
  };
}
