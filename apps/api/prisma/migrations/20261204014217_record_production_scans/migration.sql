-- CreateEnum
CREATE TYPE "ProductionTaskStatus" AS ENUM ('PENDING', 'RECEIVED', 'STAGED', 'IN_PROGRESS', 'READY');

-- CreateEnum
CREATE TYPE "ProductionScanAction" AS ENUM ('RECEIVED', 'STAGED', 'IN_PROGRESS', 'READY');

-- AlterTable
ALTER TABLE "ProductionChecklistTask" ADD COLUMN     "status" "ProductionTaskStatus" NOT NULL DEFAULT 'PENDING';

-- CreateTable
CREATE TABLE "ProductionScanEvent" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "action" "ProductionScanAction" NOT NULL,
    "scannedIdentifier" TEXT NOT NULL,
    "staffNameSnapshot" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductionScanEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductionScanEvent_taskId_createdAt_idx" ON "ProductionScanEvent"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "ProductionScanEvent_staffId_createdAt_idx" ON "ProductionScanEvent"("staffId", "createdAt");

-- AddForeignKey
ALTER TABLE "ProductionScanEvent" ADD CONSTRAINT "ProductionScanEvent_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ProductionChecklistTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionScanEvent" ADD CONSTRAINT "ProductionScanEvent_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
