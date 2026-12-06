import assert from "node:assert/strict";
import test from "node:test";
import {
  compareProductionQueueTasks,
  elapsedWeekdaysSince,
  isOrderPastDue,
  productionTaskDelay,
} from "./production-queue-rules.js";

test("counts elapsed weekdays after the scan date and skips weekends", () => {
  const friday = new Date("2026-12-04T16:00:00.000Z");
  const monday = new Date("2026-12-07T08:00:00.000Z");
  const tuesday = new Date("2026-12-08T08:00:00.000Z");

  assert.equal(elapsedWeekdaysSince(friday, friday), 0);
  assert.equal(elapsedWeekdaysSince(friday, monday), 1);
  assert.equal(elapsedWeekdaysSince(friday, tuesday), 2);
});

test("flags staged or in-progress work late only after its workday target is exceeded", () => {
  const scannedMonday = new Date("2026-12-07T16:00:00.000Z");

  assert.deepEqual(
    productionTaskDelay("IN_PROGRESS", scannedMonday, 1, new Date("2026-12-08T08:00:00.000Z")),
    { elapsedWorkdays: 1, isLate: false },
  );
  assert.deepEqual(
    productionTaskDelay("STAGED", scannedMonday, 1, new Date("2026-12-09T08:00:00.000Z")),
    { elapsedWorkdays: 2, isLate: true },
  );
});

test("resets the delay clock from the latest scan and excludes inactive statuses", () => {
  const latestScan = new Date("2026-12-08T16:00:00.000Z");
  const now = new Date("2026-12-09T08:00:00.000Z");

  assert.deepEqual(productionTaskDelay("IN_PROGRESS", latestScan, 1, now), {
    elapsedWorkdays: 1,
    isLate: false,
  });
  assert.deepEqual(productionTaskDelay("RECEIVED", latestScan, 1, now), {
    elapsedWorkdays: null,
    isLate: false,
  });
  assert.deepEqual(productionTaskDelay("PENDING", null, 1, now), {
    elapsedWorkdays: null,
    isLate: false,
  });
});

test("marks an order overdue only after its due calendar date", () => {
  const dueDate = new Date("2026-12-03T00:00:00.000Z");

  assert.equal(isOrderPastDue(dueDate, new Date("2026-12-03T23:59:00.000Z")), false);
  assert.equal(isOrderPastDue(dueDate, new Date("2026-12-04T00:00:00.000Z")), true);
  assert.equal(isOrderPastDue(null, new Date("2026-12-04T00:00:00.000Z")), false);
});

test("sorts past-due orders before task-delay-late and on-time work", () => {
  const tasks = [
    { orderDueDate: null, orderNumber: 104, isLate: false, isOrderPastDue: false },
    { orderDueDate: null, orderNumber: 103, isLate: true, isOrderPastDue: false },
    { orderDueDate: new Date("2026-12-05T00:00:00.000Z"), orderNumber: 102, isLate: true, isOrderPastDue: true },
    { orderDueDate: new Date("2026-12-03T00:00:00.000Z"), orderNumber: 101, isLate: true, isOrderPastDue: true },
  ];

  assert.deepEqual(
    tasks.sort(compareProductionQueueTasks).map(({ orderNumber }) => orderNumber),
    [101, 102, 103, 104],
  );
});
