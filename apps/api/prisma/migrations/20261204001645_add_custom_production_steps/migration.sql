/*
  Warnings:

  - Changed the type of `code` on the `ProductionStepType` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- AlterTable
DROP INDEX "ProductionStepType_code_key";

ALTER TABLE "ProductionStepType"
ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "code" TYPE TEXT USING "code"::TEXT;

UPDATE "ProductionStepType"
SET "sortOrder" = CASE "code"
    WHEN 'CUTTING' THEN 1
    WHEN 'HEAT_TREATMENT' THEN 2
    WHEN 'DRILLING' THEN 3
    WHEN 'SURFACE_TREATMENT' THEN 4
    WHEN 'EDGE_WORK' THEN 5
    WHEN 'PAINTING' THEN 6
    WHEN 'LAMINATION' THEN 7
    WHEN 'INSULATION' THEN 8
    ELSE 100
END;

-- DropEnum
DROP TYPE "ProductionStepCode";

-- CreateIndex
CREATE UNIQUE INDEX "ProductionStepType_code_key" ON "ProductionStepType"("code");
