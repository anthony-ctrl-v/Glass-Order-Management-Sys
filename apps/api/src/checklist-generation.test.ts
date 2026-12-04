import assert from "node:assert/strict";
import test from "node:test";
import { ConflictError } from "./errors.js";
import { buildChecklistForOrder } from "./checklist-generation.js";

const department = { id: "dept-cutting", name: "Cutting" };
const configuredSteps = [
  { id: "cut", code: "CUTTING", name: "Cutting", sortOrder: 1 },
  { id: "custom-pane", code: "CUSTOM_INSPECTION", name: "Inspection", sortOrder: 2 },
  { id: "heat", code: "HEAT_TREATMENT", name: "Heat treatment", sortOrder: 3 },
  { id: "drill", code: "DRILLING", name: "Drilling", sortOrder: 4 },
  { id: "surface", code: "SURFACE_TREATMENT", name: "Surface treatment", sortOrder: 5 },
  { id: "edge", code: "EDGE_WORK", name: "Edge work", sortOrder: 6 },
  { id: "paint", code: "PAINTING", name: "Painting", sortOrder: 7 },
  { id: "laminate", code: "LAMINATION", name: "Lamination", sortOrder: 8 },
  { id: "insulate", code: "INSULATION", name: "Insulation", sortOrder: 9 },
  { id: "custom-unit", code: "CUSTOM_PACKING", name: "Packing", sortOrder: 10 },
].map((step) => ({
  ...step,
  delayTargetWorkdays: 2,
  defaultDepartment: department,
}));

const orderItems = [{
  id: "item-1",
  glassUnit: {
    panes: [
      {
        id: "spec-pane-1",
        position: 1,
        heatTreatment: "HEAT_STRENGTHENED",
        hasHoles: true,
        flatPolish: true,
        bevel: false,
        surfaces: [
          {
            side: "A",
            treatments: [{
              treatment: { name: "Sand Blast", facilityWorkRequired: true, isPainting: false },
            }],
          },
          {
            side: "B",
            treatments: [{
              treatment: { name: "Blue Backpaint", facilityWorkRequired: true, isPainting: true },
            }],
          },
        ],
      },
      {
        id: "spec-pane-2",
        position: 2,
        heatTreatment: "NONE",
        hasHoles: false,
        flatPolish: false,
        bevel: true,
        surfaces: [
          { side: "A", treatments: [] },
          { side: "B", treatments: [] },
        ],
      },
    ],
    interlayers: [{ gapNumber: 1 }],
    cavities: [{ gapNumber: 2 }],
  },
}];

const physicalUnits = [{
  id: "unit-1",
  orderItemId: "item-1",
  panes: [
    { id: "physical-pane-1", paneSpecificationId: "spec-pane-1", panePosition: 1 },
    { id: "physical-pane-2", paneSpecificationId: "spec-pane-2", panePosition: 2 },
  ],
}];

test("generates pane and unit tasks from specifications with side-specific paint details", () => {
  const checklist = buildChecklistForOrder(configuredSteps, orderItems, physicalUnits);

  assert.deepEqual(checklist.steps.map(({ stepCodeSnapshot }) => stepCodeSnapshot), [
    "CUTTING",
    "CUSTOM_INSPECTION",
    "HEAT_TREATMENT",
    "DRILLING",
    "SURFACE_TREATMENT",
    "EDGE_WORK",
    "PAINTING",
    "LAMINATION",
    "INSULATION",
    "CUSTOM_PACKING",
  ]);
  assert.equal(checklist.steps.find(({ stepCodeSnapshot }) => stepCodeSnapshot === "CUSTOM_INSPECTION")?.scopeSnapshot, "PANE");
  assert.equal(checklist.steps.find(({ stepCodeSnapshot }) => stepCodeSnapshot === "CUSTOM_PACKING")?.scopeSnapshot, "UNIT");
  assert.equal(checklist.tasks.filter(({ productionStepTypeId }) => productionStepTypeId === "custom-pane").length, 2);
  assert.equal(checklist.tasks.filter(({ productionStepTypeId }) => productionStepTypeId === "custom-unit").length, 1);
  assert.deepEqual(checklist.tasks.filter(({ productionStepTypeId }) => productionStepTypeId === "paint")
    .map(({ physicalPaneId, detailSnapshot }) => ({ physicalPaneId, detailSnapshot })), [
    { physicalPaneId: "physical-pane-1", detailSnapshot: "Blue Backpaint — Side B" },
  ]);
  assert.deepEqual(checklist.tasks.filter(({ productionStepTypeId }) => productionStepTypeId === "laminate")
    .map(({ physicalUnitId, detailSnapshot }) => ({ physicalUnitId, detailSnapshot })), [
    { physicalUnitId: "unit-1", detailSnapshot: "Gap 1" },
  ]);
  assert.deepEqual(checklist.tasks.filter(({ productionStepTypeId }) => productionStepTypeId === "insulate")
    .map(({ physicalUnitId, detailSnapshot }) => ({ physicalUnitId, detailSnapshot })), [
    { physicalUnitId: "unit-1", detailSnapshot: "Gap 2" },
  ]);
  assert.equal(checklist.steps[0]?.departmentNameSnapshot, "Cutting");
  assert.equal(checklist.steps[0]?.delayTargetWorkdays, 2);
});

test("omits optional step snapshots and tasks when pane/unit specifications do not require them", () => {
  const itemWithoutOptionalWork = {
    id: "item-2",
    glassUnit: {
      panes: [{
        id: "spec-pane-3",
        position: 1,
        heatTreatment: "NONE",
        hasHoles: false,
        flatPolish: false,
        bevel: false,
        surfaces: [
          { side: "A", treatments: [] },
          { side: "B", treatments: [] },
        ],
      }],
      interlayers: [],
      cavities: [],
    },
  };
  const unitWithoutAssembly = [{
    id: "unit-2",
    orderItemId: "item-2",
    panes: [{ id: "physical-pane-3", paneSpecificationId: "spec-pane-3", panePosition: 1 }],
  }];
  const checklist = buildChecklistForOrder(configuredSteps, [itemWithoutOptionalWork], unitWithoutAssembly);

  assert.deepEqual(checklist.steps.map(({ stepCodeSnapshot }) => stepCodeSnapshot), [
    "CUTTING",
    "CUSTOM_INSPECTION",
    "CUSTOM_PACKING",
  ]);
  assert.equal(checklist.tasks.length, 3);
});

test("fails release generation if a required production step is missing", () => {
  assert.throws(
    () => buildChecklistForOrder(
      configuredSteps.filter(({ code }) => code !== "CUTTING"),
      orderItems,
      physicalUnits,
    ),
    (error: unknown) => error instanceof ConflictError && error.message.includes("CUTTING"),
  );
});
