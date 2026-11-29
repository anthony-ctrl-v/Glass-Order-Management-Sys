import assert from "node:assert/strict";
import test from "node:test";
import { hasAllowedRole } from "./staff-permissions.js";
import { hashPassword, verifyPassword } from "./staff-security.js";

test("stores salted password hashes and verifies the original password", async () => {
  const password = "a secure sample password";
  const firstHash = await hashPassword(password);
  const secondHash = await hashPassword(password);

  assert.notEqual(firstHash, secondHash);
  assert.equal(await verifyPassword(password, firstHash), true);
  assert.equal(await verifyPassword("a different password", firstHash), false);
});

test("rejects unsupported password hash formats", async () => {
  assert.equal(await verifyPassword("any password", "plain-text-password"), false);
  assert.equal(await verifyPassword("any password", "scrypt$1$1$1$invalid$invalid"), false);
});

test("limits management and order privileges to the configured roles", () => {
  assert.equal(hasAllowedRole("ADMINISTRATOR", ["ADMINISTRATOR"]), true);
  assert.equal(hasAllowedRole("SUPERVISOR", ["ADMINISTRATOR", "SUPERVISOR"]), true);
  assert.equal(hasAllowedRole("SUPERVISOR", ["ADMINISTRATOR"]), false);
  assert.equal(hasAllowedRole("PRODUCTION_STAFF", ["ADMINISTRATOR", "SUPERVISOR"]), false);
});
