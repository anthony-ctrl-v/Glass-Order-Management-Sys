-- CreateEnum
CREATE TYPE "ProductionStepCode" AS ENUM ('CUTTING', 'HEAT_TREATMENT', 'DRILLING', 'SURFACE_TREATMENT', 'EDGE_WORK', 'PAINTING', 'LAMINATION', 'INSULATION');

-- CreateTable
CREATE TABLE "Department" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffDepartment" (
    "staffId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffDepartment_pkey" PRIMARY KEY ("staffId","departmentId")
);

-- CreateTable
CREATE TABLE "ProductionStepType" (
    "id" TEXT NOT NULL,
    "code" "ProductionStepCode" NOT NULL,
    "name" TEXT NOT NULL,
    "defaultDepartmentId" TEXT NOT NULL,
    "delayTargetWorkdays" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionStepType_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Department_name_key" ON "Department"("name");

-- CreateIndex
CREATE INDEX "StaffDepartment_departmentId_idx" ON "StaffDepartment"("departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionStepType_code_key" ON "ProductionStepType"("code");

-- CreateIndex
CREATE UNIQUE INDEX "ProductionStepType_name_key" ON "ProductionStepType"("name");

-- AddForeignKey
ALTER TABLE "StaffDepartment" ADD CONSTRAINT "StaffDepartment_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffDepartment" ADD CONSTRAINT "StaffDepartment_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionStepType" ADD CONSTRAINT "ProductionStepType_defaultDepartmentId_fkey" FOREIGN KEY ("defaultDepartmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "Department" ("id", "name", "createdAt", "updatedAt") VALUES
    ('dept-cutting', 'Cutting', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('dept-tempering', 'Tempering/Heatstrength', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('dept-edge-work', 'Edge Work', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('dept-drilling', 'Drilling for Holes', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('dept-sandblast', 'Sandblast', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('dept-painting', 'Painting', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('dept-lamination', 'Lamination', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('dept-insulation', 'Insulation', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "ProductionStepType" ("id", "code", "name", "defaultDepartmentId", "delayTargetWorkdays", "createdAt", "updatedAt") VALUES
    ('step-cutting', 'CUTTING', 'Cutting', 'dept-cutting', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('step-heat-treatment', 'HEAT_TREATMENT', 'Heat treatment', 'dept-tempering', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('step-drilling', 'DRILLING', 'Hole drilling', 'dept-drilling', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('step-surface-treatment', 'SURFACE_TREATMENT', 'Surface treatment', 'dept-sandblast', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('step-edge-work', 'EDGE_WORK', 'Edge work', 'dept-edge-work', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('step-painting', 'PAINTING', 'Painting', 'dept-painting', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('step-lamination', 'LAMINATION', 'Lamination', 'dept-lamination', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('step-insulation', 'INSULATION', 'Insulation', 'dept-insulation', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
