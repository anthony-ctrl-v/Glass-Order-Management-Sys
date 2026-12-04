export type ProductionScanNotification = { orderId: string };
type ProductionScanListener = (notification: ProductionScanNotification) => void;

export function createProductionScanEventHub() {
  const listeners = new Set<ProductionScanListener>();

  return {
    publish(notification: ProductionScanNotification) {
      for (const listener of listeners) {
        try {
          listener(notification);
        } catch (error) {
          console.error("Could not notify a production scan subscriber:", error);
        }
      }
    },
    subscribe(listener: ProductionScanListener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const productionScanEventHub = createProductionScanEventHub();
