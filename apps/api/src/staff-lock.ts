import type { Prisma } from "@prisma/client";

export async function lockStaffAccounts(transaction: Prisma.TransactionClient): Promise<void> {
  await transaction.$queryRaw`SELECT pg_advisory_xact_lock(1196379475) IS NULL AS locked`;
}
