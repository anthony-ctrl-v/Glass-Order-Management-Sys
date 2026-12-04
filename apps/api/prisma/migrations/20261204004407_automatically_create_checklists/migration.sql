-- AlterTable
ALTER TABLE "GlassCatalogEntry" ADD COLUMN     "isPainting" BOOLEAN NOT NULL DEFAULT false;

-- CreateEnum
CREATE TYPE "ChecklistStepScope" AS ENUM ('PANE', 'UNIT');

-- CreateTable
CREATE TABLE "OrderChecklistStep" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "productionStepTypeId" TEXT NOT NULL,
    "stepCodeSnapshot" TEXT NOT NULL,
    "nameSnapshot" TEXT NOT NULL,
    "scopeSnapshot" "ChecklistStepScope" NOT NULL,
    "departmentId" TEXT NOT NULL,
    "departmentNameSnapshot" TEXT NOT NULL,
    "delayTargetWorkdays" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderChecklistStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionChecklistTask" (
    "id" TEXT NOT NULL,
    "orderChecklistStepId" TEXT NOT NULL,
    "physicalPaneId" TEXT,
    "physicalUnitId" TEXT,
    "detailSnapshot" TEXT,
    "startedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductionChecklistTask_pkey" PRIMARY KEY ("id")
);

-- A checklist task belongs to exactly one physical unit or pane.
ALTER TABLE "ProductionChecklistTask"
ADD CONSTRAINT "ProductionChecklistTask_exactly_one_target_check"
CHECK (("physicalPaneId" IS NULL) <> ("physicalUnitId" IS NULL));

-- CreateIndex
CREATE UNIQUE INDEX "OrderChecklistStep_orderId_productionStepTypeId_key" ON "OrderChecklistStep"("orderId", "productionStepTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderChecklistStep_orderId_sortOrder_key" ON "OrderChecklistStep"("orderId", "sortOrder");

-- CreateIndex
CREATE INDEX "ProductionChecklistTask_orderChecklistStepId_idx" ON "ProductionChecklistTask"("orderChecklistStepId");

-- CreateIndex
CREATE INDEX "ProductionChecklistTask_physicalPaneId_idx" ON "ProductionChecklistTask"("physicalPaneId");

-- CreateIndex
CREATE INDEX "ProductionChecklistTask_physicalUnitId_idx" ON "ProductionChecklistTask"("physicalUnitId");

-- AddForeignKey
ALTER TABLE "OrderChecklistStep" ADD CONSTRAINT "OrderChecklistStep_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderChecklistStep" ADD CONSTRAINT "OrderChecklistStep_productionStepTypeId_fkey" FOREIGN KEY ("productionStepTypeId") REFERENCES "ProductionStepType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderChecklistStep" ADD CONSTRAINT "OrderChecklistStep_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionChecklistTask" ADD CONSTRAINT "ProductionChecklistTask_orderChecklistStepId_fkey" FOREIGN KEY ("orderChecklistStepId") REFERENCES "OrderChecklistStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionChecklistTask" ADD CONSTRAINT "ProductionChecklistTask_physicalPaneId_fkey" FOREIGN KEY ("physicalPaneId") REFERENCES "PhysicalPane"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionChecklistTask" ADD CONSTRAINT "ProductionChecklistTask_physicalUnitId_fkey" FOREIGN KEY ("physicalUnitId") REFERENCES "PhysicalGlassUnit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
