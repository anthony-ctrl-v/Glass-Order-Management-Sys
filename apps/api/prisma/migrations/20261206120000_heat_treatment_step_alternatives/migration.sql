CREATE TYPE "ProductionStepHeatTreatment" AS ENUM ('TEMPERED', 'HEAT_STRENGTHENED');

ALTER TABLE "ProductionStepType"
ADD COLUMN "paneHeatTreatment" "ProductionStepHeatTreatment";

UPDATE "ProductionStepType"
SET "paneHeatTreatment" = 'TEMPERED',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" LIKE 'CUSTOM_%'
  AND lower("name") = 'tempering';

UPDATE "ProductionStepType"
SET "paneHeatTreatment" = 'HEAT_STRENGTHENED',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'HEAT_TREATMENT'
  AND lower("name") IN ('heat strength', 'heat strengthened');

CREATE UNIQUE INDEX "ProductionStepType_paneHeatTreatment_key"
ON "ProductionStepType"("paneHeatTreatment");
