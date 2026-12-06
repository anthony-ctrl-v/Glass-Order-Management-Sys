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
  paneHeatTreatment: null,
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

test("generates one heat-treatment alternative for matching panes", () => {
  const steps = [
    { ...configuredSteps[0]!, id: "cut", code: "CUTTING", name: "Cutting", sortOrder: 1 },
    {
      ...configuredSteps[1]!,
      id: "tempering",
      code: "CUSTOM_TEMPERING",
      name: "Tempering",
      paneHeatTreatment: "TEMPERED" as const,
      sortOrder: 2,
    },
    {
      ...configuredSteps[2]!,
      id: "heat-strength",
      code: "HEAT_TREATMENT",
      name: "Heat Strength",
      paneHeatTreatment: "HEAT_STRENGTHENED" as const,
      sortOrder: 3,
    },
  ];
  const specifications = (heatTreatments: ["TEMPERED" | "HEAT_STRENGTHENED", "TEMPERED" | "HEAT_STRENGTHENED"]) => [{
    id: "item-heat",
    glassUnit: {
      ...orderItems[0]!.glassUnit!,
      panes: orderItems[0]!.glassUnit!.panes.map((pane, index) => ({
        ...pane,
        heatTreatment: heatTreatments[index]!,
      })),
    },
  }];
  const units = [{
    ...physicalUnits[0]!,
    orderItemId: "item-heat",
  }];

  const tempered = buildChecklistForOrder(steps, specifications(["TEMPERED", "TEMPERED"]), units);
  assert.deepEqual(tempered.steps.map(({ nameSnapshot }) => nameSnapshot), ["Cutting", "Tempering"]);
  assert.equal(tempered.tasks.filter(({ productionStepTypeId }) => productionStepTypeId === "tempering").length, 2);

  const strengthened = buildChecklistForOrder(steps, specifications(["HEAT_STRENGTHENED", "HEAT_STRENGTHENED"]), units);
  assert.deepEqual(strengthened.steps.map(({ nameSnapshot }) => nameSnapshot), ["Cutting", "Heat Strength"]);
  assert.equal(strengthened.tasks.filter(({ productionStepTypeId }) => productionStepTypeId === "heat-strength").length, 2);

  const mixed = buildChecklistForOrder(steps, specifications(["TEMPERED", "HEAT_STRENGTHENED"]), units);
  assert.deepEqual(mixed.steps.map(({ nameSnapshot }) => nameSnapshot), ["Cutting", "Tempering", "Heat Strength"]);
  assert.deepEqual(mixed.tasks.filter(({ productionStepTypeId }) => productionStepTypeId !== "cut")
    .map(({ productionStepTypeId, physicalPaneId }) => ({ productionStepTypeId, physicalPaneId })), [
    { productionStepTypeId: "tempering", physicalPaneId: "physical-pane-1" },
    { productionStepTypeId: "heat-strength", physicalPaneId: "physical-pane-2" },
  ]);
});

test("lets a generic heat-treatment step handle pane treatments without a specific step", () => {
  const genericSteps = configuredSteps.filter(({ code }) => code === "CUTTING" || code === "HEAT_TREATMENT");
  const itemWithBothTreatments = {
    ...orderItems[0]!,
    glassUnit: {
      ...orderItems[0]!.glassUnit!,
      panes: orderItems[0]!.glassUnit!.panes.map((pane, index) => ({
        ...pane,
        heatTreatment: index === 0 ? "TEMPERED" : "HEAT_STRENGTHENED",
      })),
    },
  };
  const checklist = buildChecklistForOrder(genericSteps, [itemWithBothTreatments], physicalUnits);

  assert.deepEqual(checklist.steps.map(({ nameSnapshot }) => nameSnapshot), ["Cutting", "Heat treatment"]);
  assert.deepEqual(checklist.tasks.filter(({ productionStepTypeId }) => productionStepTypeId === "heat")
    .map(({ detailSnapshot }) => detailSnapshot), ["tempered", "heat strengthened"]);
});
