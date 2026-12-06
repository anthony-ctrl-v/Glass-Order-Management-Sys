import assert from "node:assert/strict";
import test from "node:test";
import {
  createOrderSchema,
  createStaffSchema,
  changePasswordSchema,
  createDepartmentSchema,
  createProductionStepSchema,
  checklistContentChangeSchema,
  productionScanSchema,
  reorderChecklistSchema,
  resetStaffPasswordSchema,
  scanIdentifierSchema,
  staffLoginSchema,
  updateDepartmentSchema,
  updateOrderItemSchema,
  updateProductionStepSchema,
  updateStaffDepartmentsSchema,
} from "./validation.js";

const validOrder = {
  customerId: "customer-1",
  items: [{
    description: "Clear monolithic",
    quantity: 2,
    unitPrice: "12.50",
    glassUnit: {
      overallWidth: 12,
      overallHeight: 12,
      construction: "MONOLITHIC",
      notes: "",
      panes: [{
        glassProductId: "glass-1",
        width: 12,
        height: 12,
        thickness: 0.25,
        lowESide: null,
        heatTreatment: "NONE",
        hasHoles: false,
        flatPolish: false,
        bevel: false,
        surfaces: [
          { side: "A", treatmentIds: [] },
          { side: "B", treatmentIds: [] },
        ],
      }],
      interlayers: [],
      cavities: [],
    },
  }],
};

test("requires a complete glass specification for every order item", () => {
  const { glassUnit: _glassUnit, ...itemWithoutSpecification } = validOrder.items[0]!;
  assert.throws(() => createOrderSchema.parse({
    ...validOrder,
    items: [itemWithoutSpecification],
  }));
});

test("accepts order prices with up to two decimal places", () => {
  const parsed = createOrderSchema.parse(validOrder);

  assert.equal(parsed.items[0]?.unitPrice, "12.50");
});

test("rejects order prices that exceed the database precision", () => {
  assert.throws(() => createOrderSchema.parse({
    ...validOrder,
    items: [{ ...validOrder.items[0]!, unitPrice: "10000000000.00" }],
  }));
});

test("rejects order prices with more than two decimal places", () => {
  assert.throws(() => createOrderSchema.parse({
    ...validOrder,
    items: [{ ...validOrder.items[0]!, unitPrice: "12.505" }],
  }));
});

test("accepts valid order-item quantity and price updates", () => {
  const parsed = updateOrderItemSchema.parse({ quantity: 4, unitPrice: "24.99" });

  assert.deepEqual(parsed, { quantity: 4, unitPrice: "24.99" });
});

test("validates audited checklist content changes and normalizes optional task details", () => {
  assert.deepEqual(checklistContentChangeSchema.parse({
    reason: "  Correct work description  ",
    action: {
      type: "UPDATE_TASK_DETAIL",
      taskId: "task-1",
      detailSnapshot: "  Polish exposed edge  ",
    },
  }), {
    reason: "Correct work description",
    action: {
      type: "UPDATE_TASK_DETAIL",
      taskId: "task-1",
      detailSnapshot: "Polish exposed edge",
    },
  });
  assert.equal(checklistContentChangeSchema.parse({
    reason: "Add missing work",
    action: { type: "ADD_TASK", stepId: "step-1", targetKind: "PANE", targetId: "pane-1" },
  }).action.type, "ADD_TASK");
  assert.equal(checklistContentChangeSchema.parse({
    reason: "Remove duplicate",
    action: { type: "REMOVE_TASK", taskId: "task-1" },
  }).action.type, "REMOVE_TASK");
  assert.equal(checklistContentChangeSchema.safeParse({
    reason: " ",
    action: { type: "REMOVE_TASK", taskId: "task-1" },
  }).success, false);
  assert.equal(checklistContentChangeSchema.safeParse({
    reason: "Change department",
    action: { type: "CHANGE_STEP_DEPARTMENT", stepId: "step-1", departmentId: "" },
  }).success, false);
});

test("rejects invalid quantities and prices for order-item updates", () => {
  for (const input of [
    { quantity: 0, unitPrice: "24.99" },
    { quantity: 1.5, unitPrice: "24.99" },
    { quantity: 100_001, unitPrice: "24.99" },
    { quantity: 2, unitPrice: "24.999" },
    { quantity: 2, unitPrice: "10000000000.00" },
  ]) {
    assert.equal(updateOrderItemSchema.safeParse(input).success, false);
  }
});

test("normalizes usernames and applies the default Production Staff role", () => {
  const parsed = createStaffSchema.parse({
    username: " Line.Worker ",
    displayName: "Line Worker",
    password: "a secure sample password",
  });

  assert.equal(parsed.username, "line.worker");
  assert.equal(parsed.role, "PRODUCTION_STAFF");
});

test("accepts any non-empty password up to 128 characters for staff accounts", () => {
  for (const password of ["x", "a".repeat(128)]) {
    assert.equal(createStaffSchema.safeParse({
      username: "worker",
      displayName: "Worker",
      password,
    }).success, true);
    assert.equal(resetStaffPasswordSchema.safeParse({ password }).success, true);
  }

  for (const password of ["", "a".repeat(129)]) {
    assert.equal(createStaffSchema.safeParse({
      username: "worker",
      displayName: "Worker",
      password,
    }).success, false);
    assert.equal(resetStaffPasswordSchema.safeParse({ password }).success, false);
  }

  assert.equal(createStaffSchema.safeParse({
    username: "bad name",
    displayName: "Worker",
    password: "x",
  }).success, false);
});

test("validates the current and new passwords for self-service changes", () => {
  assert.equal(changePasswordSchema.safeParse({
    currentPassword: "old",
    newPassword: "x",
  }).success, true);
  for (const input of [
    { currentPassword: "", newPassword: "x" },
    { currentPassword: "old", newPassword: "" },
    { currentPassword: "old", newPassword: "x".repeat(129) },
  ]) {
    assert.equal(changePasswordSchema.safeParse(input).success, false);
  }
});

test("validates department names and production step defaults", () => {
  assert.deepEqual(createDepartmentSchema.parse({ name: "  Tempering  " }), { name: "Tempering" });
  assert.equal(updateDepartmentSchema.safeParse({ name: " " }).success, false);
  assert.equal(updateDepartmentSchema.safeParse({}).success, false);
  assert.equal(updateProductionStepSchema.safeParse({ delayTargetWorkdays: 1 }).success, true);
  assert.deepEqual(createProductionStepSchema.parse({
    name: "  Inspection  ",
    paneHeatTreatment: null,
    defaultDepartmentId: "dept-inspection",
    delayTargetWorkdays: 2,
    afterStepId: null,
  }), {
    name: "Inspection",
    paneHeatTreatment: null,
    defaultDepartmentId: "dept-inspection",
    delayTargetWorkdays: 2,
    afterStepId: null,
  });
  assert.equal(createProductionStepSchema.safeParse({
    name: "Inspection",
    defaultDepartmentId: "dept-inspection",
    delayTargetWorkdays: 2,
    afterStepId: "",
  }).success, false);
  assert.equal(createProductionStepSchema.safeParse({
    name: "Tempering",
    paneHeatTreatment: "TEMPERED",
    defaultDepartmentId: "dept-tempering",
    delayTargetWorkdays: 2,
    afterStepId: null,
  }).success, true);
  assert.equal(createProductionStepSchema.safeParse({
    name: "Tempering",
    paneHeatTreatment: "NONE",
    defaultDepartmentId: "dept-tempering",
    delayTargetWorkdays: 2,
    afterStepId: null,
  }).success, false);
  assert.equal(updateProductionStepSchema.safeParse({ paneHeatTreatment: "HEAT_STRENGTHENED" }).success, true);

  for (const delayTargetWorkdays of [0, 1.5, 366]) {
    assert.equal(updateProductionStepSchema.safeParse({ delayTargetWorkdays }).success, false);
    assert.equal(createProductionStepSchema.safeParse({
      name: "Inspection",
      defaultDepartmentId: "dept-inspection",
      delayTargetWorkdays,
      afterStepId: null,
    }).success, false);
  }
});

test("validates unique staff department assignments", () => {
  assert.equal(updateStaffDepartmentsSchema.safeParse({ departmentIds: [] }).success, true);
  assert.equal(updateStaffDepartmentsSchema.safeParse({ departmentIds: ["dept-1", "dept-2"] }).success, true);
  assert.equal(updateStaffDepartmentsSchema.safeParse({ departmentIds: ["dept-1", "dept-1"] }).success, false);
});

test("requires a unique non-empty sequence when reordering checklist steps", () => {
  assert.equal(reorderChecklistSchema.safeParse({ stepIds: ["step-1", "step-2"], reason: "Schedule update" }).success, true);
  assert.equal(reorderChecklistSchema.safeParse({ stepIds: [], reason: "Schedule update" }).success, false);
  assert.equal(reorderChecklistSchema.safeParse({ stepIds: ["step-1", "step-1"], reason: "Schedule update" }).success, false);
  assert.equal(reorderChecklistSchema.safeParse({ stepIds: ["step-1"], reason: " " }).success, false);
});

test("validates and trims production scan identifiers and actions", () => {
  assert.equal(scanIdentifierSchema.parse(" 123-1-2 "), "123-1-2");
  assert.deepEqual(productionScanSchema.parse({
    identifier: " 123-1-2 ",
    taskId: "task-1",
    action: "STAGED",
  }), { identifier: "123-1-2", taskId: "task-1", action: "STAGED" });
  assert.equal(productionScanSchema.safeParse({
    identifier: "123-1-2",
    taskId: "task-1",
    action: "STAGED_FOR_NEXT_DEPARTMENT",
  }).success, true);
  assert.equal(productionScanSchema.safeParse({ identifier: " ", taskId: "task-1", action: "STAGED" }).success, false);
  assert.equal(productionScanSchema.safeParse({ identifier: "123-1-2", taskId: "", action: "STAGED" }).success, false);
  assert.equal(productionScanSchema.safeParse({ identifier: "123-1-2", taskId: "task-1", action: "UNKNOWN" }).success, false);
});

test("normalizes usernames at login without trimming or changing the password", () => {
  const parsed = staffLoginSchema.parse({ username: " Line.Worker ", password: " sample password " });

  assert.equal(parsed.username, "line.worker");
  assert.equal(parsed.password, " sample password ");
});
