export type Address = {
  line1: string;
  line2: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
};

export type OrderChecklistStep = {
  id: string;
  stepCodeSnapshot: string;
  nameSnapshot: string;
  scopeSnapshot: "PANE" | "UNIT";
  departmentId: string;
  departmentNameSnapshot: string;
  delayTargetWorkdays: number;
  sortOrder: number;
  taskCount: number;
};

export type ChecklistContentChangeType = "TASK_UPDATED" | "TASK_ADDED" | "TASK_REMOVED" | "DEPARTMENT_CHANGED" | "WORKFLOW_REORDERED";

export type ChecklistContentSnapshot = Record<string, unknown>;

export type ChecklistContentChange = {
  id: string;
  changeType: ChecklistContentChangeType;
  subjectId: string;
  targetLabelSnapshot: string;
  reason: string;
  staffNameSnapshot: string;
  beforeSnapshot: ChecklistContentSnapshot | null;
  afterSnapshot: ChecklistContentSnapshot | null;
  createdAt: string;
};

export type ChecklistContentAction =
  | { type: "UPDATE_TASK_DETAIL"; taskId: string; detailSnapshot: string | null }
  | { type: "CHANGE_STEP_DEPARTMENT"; stepId: string; departmentId: string }
  | { type: "ADD_TASK"; stepId: string; targetKind: "PANE" | "UNIT"; targetId: string; detailSnapshot?: string }
  | { type: "REMOVE_TASK"; taskId: string };

export type ProductionChecklistTask = {
  id: string;
  detailSnapshot: string | null;
  startedAt: string | null;
  status: ProductionTaskStatus;
  scanEvents: ProductionTaskScanEvent[];
  checklistStep: Pick<OrderChecklistStep, "stepCodeSnapshot" | "nameSnapshot" | "departmentNameSnapshot" | "delayTargetWorkdays" | "sortOrder">;
};

export type ProductionTaskStatus = "PENDING" | "RECEIVED" | "STAGED" | "IN_PROGRESS" | "READY";
export type ProductionScanAction = Exclude<ProductionTaskStatus, "PENDING"> | "STAGED_FOR_NEXT_DEPARTMENT";

export type ProductionTaskScanEvent = {
  id?: string;
  action: ProductionScanAction;
  scannedIdentifier?: string;
  staffNameSnapshot: string;
  createdAt: string;
};

export type ProductionScanTask = ProductionChecklistTask & {
  targetIdentifier: string;
  targetLabel: string;
  canUpdate: boolean;
  canStageForNextDepartment: boolean;
  waitingForPreviousWork: boolean;
  availableActions: ProductionScanAction[];
  checklistStep: Pick<OrderChecklistStep, "stepCodeSnapshot" | "nameSnapshot" | "scopeSnapshot" | "departmentNameSnapshot" | "sortOrder">;
};

export type ProductionScanLookup = {
  orderId: string;
  orderNumber: number;
  identifier: string;
  kind: "UNIT" | "PANE";
  unitIdentifier: string;
  unitNumber: number;
  panePosition: number | null;
  tasks: ProductionScanTask[];
};

export type DepartmentQueueTask = {
  id: string;
  orderId: string;
  orderNumber: number;
  orderDueDate: string | null;
  orderItemDescription: string;
  targetIdentifier: string;
  targetLabel: string;
  stepName: string;
  detailSnapshot: string | null;
  status: ProductionTaskStatus;
  latestAction: ProductionScanAction | null;
  latestActivityAt: string | null;
  availableActions: ProductionScanAction[];
  delayTargetWorkdays: number;
  elapsedWorkdays: number | null;
  isLate: boolean;
  isOrderPastDue: boolean;
};

export type DepartmentQueue = {
  id: string;
  name: string;
  tasks: DepartmentQueueTask[];
};

export type DepartmentQueues = {
  asOf: string;
  departments: DepartmentQueue[];
};

export type OrderPhysicalTracking = {
  items: OrderItemPhysicalTracking[];
  checklistSteps: OrderChecklistStep[];
  departments: Department[];
  checklistChanges: ChecklistContentChange[];
  canReorderChecklist: boolean;
};

export type Contact = {
  name: string;
  phone: string | null;
  email: string | null;
  role: string | null;
  notes: string | null;
};

export type Customer = {
  id: string;
  legalName: string;
  phone: string | null;
  email: string | null;
  billingAddressLine1: string | null;
  billingAddressLine2: string | null;
  billingCity: string | null;
  billingRegion: string | null;
  billingPostalCode: string | null;
  billingCountry: string | null;
  shippingAddressLine1: string | null;
  shippingAddressLine2: string | null;
  shippingCity: string | null;
  shippingRegion: string | null;
  shippingPostalCode: string | null;
  shippingCountry: string | null;
  contact: Contact | null;
};

export type OrderItem = {
  id: string;
  lineNumber: number;
  description: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  glassUnit: GlassUnit | null;
};

export type ProductionReadiness = {
  status: "CANCELLED" | "NOT_RELEASED" | "CHECKLIST_UNAVAILABLE" | "INCOMPLETE" | "READY_TO_SHIP";
  totalTasks: number;
  completedTasks: number;
};

export type PhysicalPaneTracking = {
  id: string;
  panePosition: number;
  identifier: string;
  checklistTasks: ProductionChecklistTask[];
};

export type PhysicalUnitTracking = {
  id: string;
  unitNumber: number;
  identifier: string;
  checklistTasks: ProductionChecklistTask[];
  panes: PhysicalPaneTracking[];
};

export type OrderItemPhysicalTracking = {
  id: string;
  lineNumber: number;
  description: string;
  physicalUnits: PhysicalUnitTracking[];
};

export type GlassCatalogKind =
  | "GLASS_PRODUCT"
  | "SURFACE_TREATMENT"
  | "INTERLAYER_MATERIAL"
  | "INTERLAYER_COLOR"
  | "SPACER_TYPE"
  | "SPACER_COLOR";

export type GlassCatalogEntry = {
  id: string;
  kind: GlassCatalogKind;
  name: string;
  manufacturer: string | null;
  description: string | null;
  hasLowESide: boolean;
  facilityWorkRequired: boolean;
  isPainting: boolean;
  active: boolean;
};

export type GlassUnit = {
  id: string;
  overallWidth: string;
  overallHeight: string;
  construction: "MONOLITHIC" | "INSULATED" | "LAMINATED" | "LAMINATED_INSULATED";
  notes: string | null;
  panes: {
    id: string;
    position: number;
    glassProductId: string;
    glassProduct: GlassCatalogEntry;
    lowESide: "A" | "B" | null;
    width: string;
    height: string;
    thickness: string;
    heatTreatment: "NONE" | "TEMPERED" | "HEAT_STRENGTHENED";
    hasHoles: boolean;
    flatPolish: boolean;
    bevel: boolean;
    surfaces: {
      id: string;
      side: "A" | "B";
      treatments: { treatmentId: string; treatment: GlassCatalogEntry }[];
    }[];
  }[];
  interlayers: {
    id: string;
    gapNumber: number;
    sheetNumber: number;
    materialId: string;
    colorId: string;
    material: GlassCatalogEntry;
    color: GlassCatalogEntry;
    thickness: string;
    brand: string | null;
  }[];
  cavities: {
    id: string;
    gapNumber: number;
    spacerTypeId: string;
    spacerColorId: string;
    spacerType: GlassCatalogEntry;
    spacerColor: GlassCatalogEntry;
    width: string;
    gasFilled: boolean;
  }[];
};

export type GlassUnitInput = {
  overallWidth: number;
  overallHeight: number;
  construction: GlassUnit["construction"];
  notes: string;
  panes: {
    glassProductId: string;
    width: number;
    height: number;
    thickness: number;
    lowESide: GlassUnit["panes"][number]["lowESide"];
    heatTreatment: GlassUnit["panes"][number]["heatTreatment"];
    hasHoles: boolean;
    flatPolish: boolean;
    bevel: boolean;
    surfaces: { side: "A" | "B"; treatmentIds: string[] }[];
  }[];
  interlayers: {
    gapNumber: number;
    sheetNumber: number;
    materialId: string;
    colorId: string;
    thickness: number;
    brand: string;
  }[];
  cavities: {
    gapNumber: number;
    spacerTypeId: string;
    spacerColorId: string;
    width: number;
    gasFilled: boolean;
  }[];
};

export type Order = {
  id: string;
  orderNumber: number;
  status: "DRAFT" | "OPEN" | "CANCELLED";
  releasedAt: string | null;
  dueDate: string | null;
  createdAt: string;
  totalPrice: string;
  productionReadiness: ProductionReadiness;
  customer: Customer;
  items: OrderItem[];
};

export type StaffRole = "ADMINISTRATOR" | "SUPERVISOR" | "PRODUCTION_STAFF";

export type StaffUser = {
  id: string;
  username: string;
  displayName: string;
  role: StaffRole;
  active: boolean;
};

export type StaffAccount = StaffUser & {
  createdAt: string;
  departments: Department[];
};

export type Department = {
  id: string;
  name: string;
};

export type ProductionStepType = {
  id: string;
  code: string;
  name: string;
  paneHeatTreatment: "TEMPERED" | "HEAT_STRENGTHENED" | null;
  defaultDepartmentId: string;
  sortOrder: number;
  delayTargetWorkdays: number;
  defaultDepartment: Department;
};
