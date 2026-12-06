CREATE TYPE "ChecklistContentChangeType" AS ENUM (
    'TASK_UPDATED',
    'TASK_ADDED',
    'TASK_REMOVED',
    'DEPARTMENT_CHANGED'
);

CREATE TABLE "ChecklistContentChange" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "staffNameSnapshot" TEXT NOT NULL,
    "changeType" "ChecklistContentChangeType" NOT NULL,
    "subjectId" TEXT NOT NULL,
    "targetLabelSnapshot" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "beforeSnapshot" JSONB,
    "afterSnapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChecklistContentChange_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ChecklistContentChange_orderId_createdAt_idx"
    ON "ChecklistContentChange"("orderId", "createdAt");
CREATE INDEX "ChecklistContentChange_staffId_createdAt_idx"
    ON "ChecklistContentChange"("staffId", "createdAt");

ALTER TABLE "ChecklistContentChange"
    ADD CONSTRAINT "ChecklistContentChange_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "Order"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChecklistContentChange"
    ADD CONSTRAINT "ChecklistContentChange_staffId_fkey"
    FOREIGN KEY ("staffId") REFERENCES "Staff"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
