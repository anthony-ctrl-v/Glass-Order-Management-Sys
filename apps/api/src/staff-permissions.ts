import type { StaffRole } from "./validation.js";

export function hasAllowedRole(role: StaffRole, allowedRoles: readonly StaffRole[]): boolean {
  return allowedRoles.includes(role);
}
