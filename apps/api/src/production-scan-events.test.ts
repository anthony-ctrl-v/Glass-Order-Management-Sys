import assert from "node:assert/strict";
import test from "node:test";
import { createProductionScanEventHub } from "./production-scan-events.js";

test("publishes scan notifications to connected listeners", () => {
  const hub = createProductionScanEventHub();
  const received: string[] = [];
  hub.subscribe(({ orderId }) => received.push(orderId));

  hub.publish({ orderId: "order-1" });

  assert.deepEqual(received, ["order-1"]);
});

test("stops notifying a listener after it unsubscribes", () => {
  const hub = createProductionScanEventHub();
  const received: string[] = [];
  const unsubscribe = hub.subscribe(({ orderId }) => received.push(orderId));

  unsubscribe();
  hub.publish({ orderId: "order-1" });

  assert.deepEqual(received, []);
});
