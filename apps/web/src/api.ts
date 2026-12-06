import type {
  Customer,
  ChecklistContentAction,
  Department,
  GlassCatalogEntry,
  GlassUnit,
  GlassUnitInput,
  Order,
  OrderPhysicalTracking,
  OrderItem,
  ProductionScanAction,
  ProductionScanLookup,
  ProductionTaskScanEvent,
  ProductionStepType,
  DepartmentQueues,
  StaffAccount,
  StaffRole,
  StaffUser,
} from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const body = await response.text();
  let result: unknown;
  try {
    result = body ? JSON.parse(body) as unknown : null;
  } catch {
    result = body;
  }

  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/")) {
      window.dispatchEvent(new Event("goms:session-expired"));
    }
    const message = typeof result === "object" && result !== null && "error" in result
      ? String(result.error)
      : typeof result === "string" && result
        ? result
        : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  if (result === null) throw new Error("The server returned an empty response.");
  return result as T;
}

export const api = {
  currentSession: () => request<{ user: StaffUser | null }>("/auth/session"),
  login: (body: { username: string; password: string }) =>
    request<{ user: StaffUser; expiresAt: string }>("/auth/login", { method: "POST", body: JSON.stringify(body) }),
  changeOwnPassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>("/auth/change-password", { method: "POST", body: JSON.stringify(body) }),
  logout: () => request<{ ok: boolean }>("/auth/logout", { method: "POST" }),
  staff: () => request<StaffAccount[]>("/staff"),
  createStaff: (body: { username: string; displayName: string; password: string; role: StaffRole }) =>
    request<StaffAccount>("/staff", { method: "POST", body: JSON.stringify(body) }),
  updateStaffStatus: (id: string, active: boolean) =>
    request<StaffAccount>(`/staff/${id}`, { method: "PATCH", body: JSON.stringify({ active }) }),
  updateStaffDepartments: (id: string, departmentIds: string[]) =>
    request<StaffAccount>(`/staff/${id}/departments`, { method: "PUT", body: JSON.stringify({ departmentIds }) }),
  resetStaffPassword: (id: string, password: string) =>
    request<{ ok: boolean }>(`/staff/${id}/reset-password`, { method: "POST", body: JSON.stringify({ password }) }),
  productionDepartments: () => request<Department[]>("/production-setup/departments"),
  createProductionDepartment: (name: string) =>
    request<Department>("/production-setup/departments", { method: "POST", body: JSON.stringify({ name }) }),
  updateProductionDepartment: (id: string, name: string) =>
    request<Department>(`/production-setup/departments/${id}`, { method: "PATCH", body: JSON.stringify({ name }) }),
  deleteProductionDepartment: (id: string) =>
    request<{ ok: boolean }>(`/production-setup/departments/${id}`, { method: "DELETE" }),
  productionSteps: () => request<ProductionStepType[]>("/production-setup/steps"),
  productionQueues: () => request<DepartmentQueues>("/production-scans/queues"),
  createProductionStep: (body: {
    name: string;
    paneHeatTreatment: ProductionStepType["paneHeatTreatment"];
    defaultDepartmentId: string;
    delayTargetWorkdays: number;
    afterStepId: string | null;
  }) =>
    request<ProductionStepType>("/production-setup/steps", { method: "POST", body: JSON.stringify(body) }),
  updateProductionStep: (id: string, body: {
    name: string;
    paneHeatTreatment: ProductionStepType["paneHeatTreatment"];
    defaultDepartmentId: string;
    delayTargetWorkdays: number;
  }) =>
    request<ProductionStepType>(`/production-setup/steps/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  customers: () => request<Customer[]>("/customers"),
  createCustomer: (body: unknown) =>
    request<Customer>("/customers", { method: "POST", body: JSON.stringify(body) }),
  updateCustomer: (id: string, body: unknown) =>
    request<Customer>(`/customers/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  orders: () => request<Order[]>("/orders"),
  order: (id: string) => request<Order>(`/orders/${id}`),
  orderPhysicalTracking: (id: string) =>
    request<OrderPhysicalTracking>(`/orders/${id}/physical-tracking`),
  reorderOrderChecklist: (id: string, stepIds: string[], reason: string) =>
    request<{ ok: boolean }>(`/orders/${id}/checklist/order`, { method: "PUT", body: JSON.stringify({ stepIds, reason }) }),
  recordChecklistContentChange: (id: string, body: { reason: string; action: ChecklistContentAction }) =>
    request<{ ok: boolean; changeId: string }>(`/orders/${id}/checklist-changes`, { method: "POST", body: JSON.stringify(body) }),
  lookupProductionScan: (identifier: string) =>
    request<ProductionScanLookup>(`/production-scans/lookup?identifier=${encodeURIComponent(identifier)}`),
  recordProductionScan: (body: { identifier: string; taskId: string; action: ProductionScanAction }) =>
    request<{ orderId: string; event: ProductionTaskScanEvent }>("/production-scans", { method: "POST", body: JSON.stringify(body) }),
  createOrder: (body: unknown) =>
    request<Order>("/orders", { method: "POST", body: JSON.stringify(body) }),
  releaseOrder: (id: string) =>
    request<Order>(`/orders/${id}/release`, { method: "POST" }),
  updateOrder: (id: string, body: unknown) =>
    request<Order>(`/orders/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  updateOrderItem: (orderId: string, itemId: string, body: { quantity: number; unitPrice: string }) =>
    request<OrderItem>(`/orders/${orderId}/items/${itemId}`, { method: "PATCH", body: JSON.stringify(body) }),
  glassCatalogs: () => request<GlassCatalogEntry[]>("/glass-catalogs"),
  createGlassCatalog: (body: Omit<GlassCatalogEntry, "id">) =>
    request<GlassCatalogEntry>("/glass-catalogs", { method: "POST", body: JSON.stringify(body) }),
  updateGlassCatalog: (id: string, body: Partial<Omit<GlassCatalogEntry, "id">>) =>
    request<GlassCatalogEntry>(`/glass-catalogs/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  saveGlassUnit: (orderItemId: string, body: GlassUnitInput) =>
    request<GlassUnit>(`/order-items/${orderItemId}/glass-unit`, { method: "PUT", body: JSON.stringify(body) }),
};
