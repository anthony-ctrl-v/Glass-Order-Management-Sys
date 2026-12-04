import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { api } from "./api";
import { GlassCatalogManager } from "./GlassCatalogManager";
import { GlassUnitEditor } from "./GlassUnitEditor";
import { ProductionScanWorkspace } from "./ProductionScanWorkspace";
import { ProductionSetup } from "./ProductionSetup";
import { StaffLogin } from "./StaffLogin";
import { StaffManager } from "./StaffManager";
import { formatInches } from "./format-inches";
import type {
  Customer,
  GlassCatalogEntry,
  GlassUnit,
  GlassUnitInput,
  Order,
  OrderChecklistStep,
  OrderItem,
  OrderPhysicalTracking,
  OrderItemPhysicalTracking,
  ProductionChecklistTask,
  StaffRole,
  StaffUser,
} from "./types";

type CustomerForm = {
  legalName: string;
  phone: string;
  email: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  contactRole: string;
  contactNotes: string;
  billingLine1: string;
  billingLine2: string;
  billingCity: string;
  billingRegion: string;
  billingPostalCode: string;
  billingCountry: string;
  shippingLine1: string;
  shippingLine2: string;
  shippingCity: string;
  shippingRegion: string;
  shippingPostalCode: string;
  shippingCountry: string;
};

type ItemDraft = {
  description: string;
  quantity: number;
  unitPrice: string;
  glassUnit: GlassUnitInput | null;
};

type OrderItemEditDraft = {
  orderId: string;
  itemId: string;
  quantity: string;
  unitPrice: string;
};

const emptyCustomer: CustomerForm = {
  legalName: "",
  phone: "",
  email: "",
  contactName: "",
  contactPhone: "",
  contactEmail: "",
  contactRole: "",
  contactNotes: "",
  billingLine1: "",
  billingLine2: "",
  billingCity: "",
  billingRegion: "",
  billingPostalCode: "",
  billingCountry: "United States",
  shippingLine1: "",
  shippingLine2: "",
  shippingCity: "",
  shippingRegion: "",
  shippingPostalCode: "",
  shippingCountry: "United States",
};

const emptyItem: ItemDraft = { description: "", quantity: 1, unitPrice: "", glassUnit: null };
const staffRoleLabels: Record<StaffRole, string> = {
  ADMINISTRATOR: "Administrator",
  SUPERVISOR: "Supervisor",
  PRODUCTION_STAFF: "Production Staff",
};

function addressFields(line1: string, line2: string, city: string, region: string, postalCode: string, country: string) {
  return { line1, line2, city, region, postalCode, country };
}

function customerAddress(customer: Customer | undefined, type: "billing" | "shipping") {
  if (!customer) return { line1: "", line2: "", city: "", region: "", postalCode: "", country: "" };
  return type === "billing"
    ? {
        line1: customer.billingAddressLine1 ?? "",
        line2: customer.billingAddressLine2 ?? "",
        city: customer.billingCity ?? "",
        region: customer.billingRegion ?? "",
        postalCode: customer.billingPostalCode ?? "",
        country: customer.billingCountry ?? "",
      }
    : {
        line1: customer.shippingAddressLine1 ?? "",
        line2: customer.shippingAddressLine2 ?? "",
        city: customer.shippingCity ?? "",
        region: customer.shippingRegion ?? "",
        postalCode: customer.shippingPostalCode ?? "",
        country: customer.shippingCountry ?? "",
      };
}

function formatCurrency(value: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(value));
}

type PhysicalTrackingDisplayProps = {
  lineNumber: number;
  isLoading: boolean;
  hasLoaded: boolean;
  tracking: OrderItemPhysicalTracking | undefined;
  onRetry: () => void;
};

const noChecklistSteps: OrderChecklistStep[] = [];
const productionTaskStatusLabels: Record<ProductionChecklistTask["status"], string> = {
  PENDING: "Not started",
  RECEIVED: "Received",
  STAGED: "Staged",
  IN_PROGRESS: "In progress",
  READY: "Ready",
};

function PhysicalTrackingDisplay({
  lineNumber,
  isLoading,
  hasLoaded,
  tracking,
  onRetry,
}: PhysicalTrackingDisplayProps) {
  return (
    <section className="physical-tracking" aria-label={`Physical tracking for line ${lineNumber}`}>
      <h4>Physical tracking</h4>
      {isLoading ? <p className="form-hint">Loading tracking records…</p> : !hasLoaded ? (
        <button className="edit-button" type="button" onClick={onRetry}>Retry loading tracking records</button>
      ) : !tracking || tracking.physicalUnits.length === 0 ? (
        <p className="form-hint">No physical units are recorded for this order item.</p>
      ) : (
        <ol className="physical-unit-list">
          {tracking.physicalUnits.map((unit) => <li className="physical-unit" key={unit.id}>
            <div className="physical-unit-heading"><strong>Unit {unit.unitNumber}</strong><code>{unit.identifier}</code></div>
            {unit.checklistTasks.length > 0 && <ChecklistTaskList label="Unit checklist" tasks={unit.checklistTasks} />}
            <ul className="physical-pane-list">
              {unit.panes.map((pane) => <li key={pane.id}>
                <span>Pane {pane.panePosition}</span><code>{pane.identifier}</code>
                {pane.checklistTasks.length > 0 && <ChecklistTaskList label="Pane checklist" tasks={pane.checklistTasks} />}
              </li>)}
            </ul>
          </li>)}
        </ol>
      )}
    </section>
  );
}

function ChecklistTaskList({ label, tasks }: { label: string; tasks: ProductionChecklistTask[] }) {
  return (
    <div className="checklist-task-group">
      <strong>{label}</strong>
      <ol className="physical-task-list">
        {tasks.map((task) => <li key={task.id}>
          <span>{task.checklistStep.nameSnapshot}{task.detailSnapshot ? ` — ${task.detailSnapshot}` : ""}</span>
          <span className={`task-status ${task.status.toLowerCase().replaceAll("_", "-")}`}>{productionTaskStatusLabels[task.status]}</span>
          <small>{task.checklistStep.departmentNameSnapshot} · {task.checklistStep.delayTargetWorkdays} workday target</small>
          {task.scanEvents[0] && <small>Last updated by {task.scanEvents[0].staffNameSnapshot} · {new Date(task.scanEvents[0].createdAt).toLocaleString()}</small>}
        </li>)}
      </ol>
    </div>
  );
}

type OrderChecklistEditorProps = {
  orderNumber: number;
  steps: OrderChecklistStep[];
  isLoading: boolean;
  canReorder: boolean;
  isAdministrator: boolean;
  isSaving: boolean;
  onSave: (stepIds: string[]) => Promise<boolean>;
};

function OrderChecklistEditor({
  orderNumber,
  steps,
  isLoading,
  canReorder,
  isAdministrator,
  isSaving,
  onSave,
}: OrderChecklistEditorProps) {
  const [orderedIds, setOrderedIds] = useState(() => steps.map(({ id }) => id));
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    setOrderedIds(steps.map(({ id }) => id));
    setIsEditing(false);
  }, [steps]);

  const orderedSteps = orderedIds
    .map((id) => steps.find((step) => step.id === id))
    .filter((step): step is OrderChecklistStep => step !== undefined);
  const hasChanges = orderedSteps.some((step, index) => steps[index]?.id !== step.id);

  function canMoveStep(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    const moving = orderedSteps[index];
    const target = orderedSteps[targetIndex];
    if (!moving || !target || moving.scopeSnapshot !== target.scopeSnapshot) return false;
    return !(
      (moving.stepCodeSnapshot === "LAMINATION" && target.stepCodeSnapshot === "INSULATION")
      || (moving.stepCodeSnapshot === "INSULATION" && target.stepCodeSnapshot === "LAMINATION")
    );
  }

  function moveStep(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (!isEditing || !canReorder || isSaving || targetIndex < 0 || targetIndex >= orderedIds.length || !canMoveStep(index, direction)) return;
    setOrderedIds((current) => {
      const next = [...current];
      [next[index], next[targetIndex]] = [next[targetIndex]!, next[index]!];
      return next;
    });
  }

  function cancelEditing() {
    setOrderedIds(steps.map(({ id }) => id));
    setIsEditing(false);
  }

  async function saveChanges() {
    if (!hasChanges || isSaving) return;
    if (await onSave(orderedIds)) setIsEditing(false);
  }

  return (
    <section className="checklist-workflow" aria-label={`Checklist workflow for order ${orderNumber}`}>
      <div className="checklist-workflow-heading">
        <div><p className="eyebrow">GENERATED FROM GLASS SPECIFICATIONS</p><h4>Production checklist workflow</h4></div>
        {steps.length > 0 && <span className="count-pill">{steps.length} step types</span>}
      </div>
      {isLoading ? <p className="form-hint">Loading generated checklists…</p> : steps.length === 0 ? (
        <p className="form-hint">No generated checklist steps were found for this released order.</p>
      ) : (
        <>
          <p className="form-hint">Step defaults are saved with this order. Reorder before production starts; pane work stays before unit assembly and lamination stays before insulation. Steps cannot be added or removed here.</p>
          <ol className="checklist-order-list">
            {orderedSteps.map((step, index) => <li key={step.id}>
              <span className="checklist-order-number">{index + 1}</span>
              <span className="checklist-order-label"><strong>{step.nameSnapshot}</strong><small>{step.scopeSnapshot === "PANE" ? "Pane" : "Unit"} work · {step.departmentNameSnapshot} · {step.taskCount} task{step.taskCount === 1 ? "" : "s"}</small></span>
              {isEditing && isAdministrator && <span className="checklist-order-controls">
                <button className="edit-button" type="button" aria-label={`Move ${step.nameSnapshot} up`} disabled={!canReorder || isSaving || !canMoveStep(index, -1)} onClick={() => moveStep(index, -1)}>↑</button>
                <button className="edit-button" type="button" aria-label={`Move ${step.nameSnapshot} down`} disabled={!canReorder || isSaving || !canMoveStep(index, 1)} onClick={() => moveStep(index, 1)}>↓</button>
              </span>}
            </li>)}
          </ol>
          {isAdministrator && !canReorder && <p className="form-hint">Reordering is locked because production has started or this order was cancelled.</p>}
          {isAdministrator && (canReorder || isEditing) && <div className="item-edit-actions">
            {isEditing ? (
              <>
                {hasChanges && <button className="primary-button" type="button" disabled={!canReorder || isSaving} onClick={() => void saveChanges()}>
                  {isSaving ? "Saving workflow…" : "Save workflow order"}
                </button>}
                <button className="secondary-button" type="button" disabled={isSaving} onClick={cancelEditing}>Cancel</button>
              </>
            ) : (
              <button className="edit-button" type="button" onClick={() => setIsEditing(true)}>Edit workflow</button>
            )}
          </div>}
        </>
      )}
    </section>
  );
}

type StaffAccountMenuProps = {
  currentUser: StaffUser;
  onSignOut: () => void;
  onPasswordChanged: () => void;
};

function StaffAccountMenu({ currentUser, onSignOut, onPasswordChanged }: StaffAccountMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  function closePasswordDialog() {
    setPasswordDialogOpen(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError("");
  }

  async function submitPasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }

    setSaving(true);
    try {
      await api.changeOwnPassword({ currentPassword, newPassword });
      closePasswordDialog();
      onPasswordChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change your password.");
    } finally {
      setSaving(false);
    }
  }

  function openPasswordDialog() {
    setMenuOpen(false);
    setError("");
    setPasswordDialogOpen(true);
  }

  return (
    <div className="topbar-account-menu" ref={menuRef}>
      <button
        className="topbar-account-button"
        type="button"
        aria-label={`Account menu for ${currentUser.displayName}`}
        aria-expanded={menuOpen}
        aria-controls="staff-account-menu"
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span className="topbar-account-label">{currentUser.displayName} · {staffRoleLabels[currentUser.role]}</span>
        <span className="topbar-account-short">{currentUser.displayName.slice(0, 1).toUpperCase()}</span>
        <span className="topbar-account-chevron" aria-hidden="true">⌄</span>
      </button>
      {menuOpen && <div className="account-dropdown" id="staff-account-menu">
        <div className="account-dropdown-identity">
          <strong>{currentUser.displayName}</strong>
          <span>{currentUser.username} · {staffRoleLabels[currentUser.role]}</span>
        </div>
        <button type="button" onClick={openPasswordDialog}>Change password</button>
        <button type="button" onClick={onSignOut}>Sign out</button>
      </div>}
      {passwordDialogOpen && <div
        className="account-dialog-backdrop"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) closePasswordDialog();
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") closePasswordDialog();
        }}
      >
        <section className="panel account-dialog" role="dialog" aria-modal="true" aria-labelledby="account-password-title">
          <div className="panel-heading">
            <div><p className="eyebrow">ACCOUNT SECURITY</p><h2 id="account-password-title">Change your password</h2></div>
            <button className="edit-button" type="button" aria-label="Close password dialog" onClick={closePasswordDialog}>×</button>
          </div>
          {error && <div className="alert error" role="alert">{error}</div>}
          <form className="form-stack" onSubmit={(event) => void submitPasswordChange(event)}>
            <label>Current password<input autoFocus required maxLength={128} type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
            <label>New password<input required maxLength={128} type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /><span className="form-hint">Any non-empty password up to 128 characters.</span></label>
            <label>Confirm new password<input required maxLength={128} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>
            <div className="account-dialog-actions">
              <button className="edit-button" type="button" onClick={closePasswordDialog}>Cancel</button>
              <button className="primary-button" type="submit" disabled={saving}>{saving ? "Changing…" : "Change password"}</button>
            </div>
          </form>
        </section>
      </div>}
    </div>
  );
}

export default function App() {
  const [currentStaff, setCurrentStaff] = useState<StaffUser | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [physicalTrackingByOrder, setPhysicalTrackingByOrder] = useState<Record<string, OrderPhysicalTracking>>({});
  const [glassCatalogs, setGlassCatalogs] = useState<GlassCatalogEntry[]>([]);
  const [activeView, setActiveView] = useState<"orders" | "catalogs" | "staff" | "productionSetup" | "productionScans">("orders");
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [editingSpecItemId, setEditingSpecItemId] = useState<string | null>(null);
  const [editingOrderItem, setEditingOrderItem] = useState<OrderItemEditDraft | null>(null);
  const [customerForm, setCustomerForm] = useState<CustomerForm>(emptyCustomer);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [editingSpecDraftIndex, setEditingSpecDraftIndex] = useState<number | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [billingSnapshot, setBillingSnapshot] = useState(customerAddress(undefined, "billing"));
  const [shippingSnapshot, setShippingSnapshot] = useState(customerAddress(undefined, "shipping"));
  const [shippingContact, setShippingContact] = useState({ name: "", phone: "", email: "" });
  const [dueDate, setDueDate] = useState("");
  const [items, setItems] = useState<ItemDraft[]>([{ ...emptyItem }]);
  const [loading, setLoading] = useState(true);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [sessionMessage, setSessionMessage] = useState("");
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [savingOrderItem, setSavingOrderItem] = useState(false);
  const [releasingOrderId, setReleasingOrderId] = useState<string | null>(null);
  const [loadingTrackingOrderId, setLoadingTrackingOrderId] = useState<string | null>(null);
  const [savingChecklistOrderId, setSavingChecklistOrderId] = useState<string | null>(null);
  const [latestScanUpdate, setLatestScanUpdate] = useState<{ orderId: string; sequence: number } | null>(null);
  const [scanConnectionVersion, setScanConnectionVersion] = useState(0);
  const [scanStreamConnected, setScanStreamConnected] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const scanUpdateSequence = useRef(0);
  const physicalTrackingByOrderRef = useRef(physicalTrackingByOrder);
  physicalTrackingByOrderRef.current = physicalTrackingByOrder;

  async function refresh() {
    setError("");
    try {
      const [customerRows, orderRows, catalogRows] = await Promise.all([api.customers(), api.orders(), api.glassCatalogs()]);
      setCustomers(customerRows);
      setOrders(orderRows);
      setGlassCatalogs(catalogRows);
      setSelectedCustomerId((current) => current || customerRows[0]?.id || "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load records.");
    } finally {
      setLoading(false);
    }
  }

  async function signOut() {
    try {
      await api.logout();
    } catch (caught) {
      setSessionMessage(caught instanceof Error ? caught.message : "Could not end the session.");
    }
    setCurrentStaff(null);
    setCustomers([]);
    setOrders([]);
    setGlassCatalogs([]);
    setPhysicalTrackingByOrder({});
    setActiveView("orders");
    setLoading(false);
  }

  async function loadPhysicalTracking(orderId: string) {
    setLoadingTrackingOrderId(orderId);
    setError("");
    try {
      const tracking = await api.orderPhysicalTracking(orderId);
      setPhysicalTrackingByOrder((current) => ({ ...current, [orderId]: tracking }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load physical tracking.");
    } finally {
      setLoadingTrackingOrderId((current) => current === orderId ? null : current);
    }
  }

  async function saveChecklistOrder(orderId: string, stepIds: string[]): Promise<boolean> {
    setSavingChecklistOrderId(orderId);
    setError("");
    setNotice("");
    try {
      await api.reorderOrderChecklist(orderId, stepIds);
      const tracking = await api.orderPhysicalTracking(orderId);
      setPhysicalTrackingByOrder((current) => ({ ...current, [orderId]: tracking }));
      const order = orders.find(({ id }) => id === orderId);
      setNotice(order ? `Order #${order.orderNumber} checklist workflow updated.` : "Checklist workflow updated.");
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not reorder the checklist workflow.");
      return false;
    } finally {
      setSavingChecklistOrderId((current) => current === orderId ? null : current);
    }
  }

  function toggleOrderDetails(order: Order) {
    if (expandedOrderId === order.id) {
      setExpandedOrderId(null);
      return;
    }
    setExpandedOrderId(order.id);
    setEditingSpecItemId(null);
    setEditingOrderItem(null);
    if (order.releasedAt && !physicalTrackingByOrder[order.id]) {
      void loadPhysicalTracking(order.id);
    }
  }

  useEffect(() => {
    let active = true;
    void api.currentSession()
      .then(({ user }) => {
        if (!active) return;
        setCurrentStaff(user);
        if (!user) setLoading(false);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setSessionMessage(caught instanceof Error ? caught.message : "Could not check the staff session.");
        setLoading(false);
      })
      .finally(() => {
        if (active) setSessionLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (currentStaff) {
      setLoading(true);
      void refresh();
    }
  }, [currentStaff?.id]);

  useEffect(() => {
    if (!currentStaff) return;

    const source = new EventSource("/api/production-scans/events", { withCredentials: true });
    const refreshTracking = (orderId: string) => {
      void api.orderPhysicalTracking(orderId)
        .then((tracking) => setPhysicalTrackingByOrder((current) => ({ ...current, [orderId]: tracking })))
        .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "Could not refresh production tracking."));
    };
    const refreshLoadedTracking = () => {
      for (const orderId of Object.keys(physicalTrackingByOrderRef.current)) refreshTracking(orderId);
    };
    const handleScanUpdate = (event: Event) => {
      const orderId = (event as MessageEvent<string>).data;
      if (!orderId) return;
      scanUpdateSequence.current += 1;
      setLatestScanUpdate({ orderId, sequence: scanUpdateSequence.current });
      if (physicalTrackingByOrderRef.current[orderId]) refreshTracking(orderId);
    };

    source.onopen = () => {
      setScanStreamConnected(true);
      setScanConnectionVersion((current) => current + 1);
      refreshLoadedTracking();
    };
    source.onerror = () => setScanStreamConnected(false);
    source.addEventListener("production-scan", handleScanUpdate);
    source.addEventListener("session-expired", () => window.dispatchEvent(new Event("goms:session-expired")));
    return () => {
      source.close();
      setScanStreamConnected(false);
    };
  }, [currentStaff?.id]);

  useEffect(() => {
    const handleSessionExpired = () => {
      setCurrentStaff(null);
      setCustomers([]);
      setOrders([]);
      setGlassCatalogs([]);
      setPhysicalTrackingByOrder({});
      setActiveView("orders");
      setLoading(false);
      setSessionMessage("Your session expired or your account was disabled. Please sign in again.");
    };
    window.addEventListener("goms:session-expired", handleSessionExpired);
    return () => window.removeEventListener("goms:session-expired", handleSessionExpired);
  }, []);

  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId);
  const draftTotal = useMemo(
    () => items.reduce((total, item) => total + (Number(item.unitPrice) || 0) * item.quantity, 0),
    [items],
  );

  useEffect(() => {
    if (!selectedCustomer) return;
    setBillingSnapshot(customerAddress(selectedCustomer, "billing"));
    setShippingSnapshot(customerAddress(selectedCustomer, "shipping"));
    setShippingContact({
      name: selectedCustomer.contact?.name ?? "",
      phone: selectedCustomer.contact?.phone ?? "",
      email: selectedCustomer.contact?.email ?? "",
    });
  }, [selectedCustomer]);

  async function submitCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingCustomer(true);
    setError("");
    setNotice("");
    try {
      const customerInput = {
        legalName: customerForm.legalName,
        phone: customerForm.phone || null,
        email: customerForm.email || null,
        billingAddress: addressFields(customerForm.billingLine1, customerForm.billingLine2, customerForm.billingCity, customerForm.billingRegion, customerForm.billingPostalCode, customerForm.billingCountry),
        shippingAddress: addressFields(customerForm.shippingLine1, customerForm.shippingLine2, customerForm.shippingCity, customerForm.shippingRegion, customerForm.shippingPostalCode, customerForm.shippingCountry),
        contact: {
          name: customerForm.contactName,
          phone: customerForm.contactPhone || null,
          email: customerForm.contactEmail || null,
          role: customerForm.contactRole || null,
          notes: customerForm.contactNotes || null,
        },
      };
      const saved = editingCustomerId
        ? await api.updateCustomer(editingCustomerId, customerInput)
        : await api.createCustomer(customerInput);
      const wasEditing = Boolean(editingCustomerId);
      setEditingCustomerId(null);
      setCustomerForm(emptyCustomer);
      await refresh();
      setSelectedCustomerId(saved.id);
      setNotice(`${saved.legalName} was ${wasEditing ? "updated" : "added"}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save customer.");
    } finally {
      setSavingCustomer(false);
    }
  }

  function editCustomer(customer: Customer) {
    setEditingCustomerId(customer.id);
    setCustomerForm({
      legalName: customer.legalName,
      phone: customer.phone ?? "",
      email: customer.email ?? "",
      contactName: customer.contact?.name ?? "",
      contactPhone: customer.contact?.phone ?? "",
      contactEmail: customer.contact?.email ?? "",
      contactRole: customer.contact?.role ?? "",
      contactNotes: customer.contact?.notes ?? "",
      billingLine1: customer.billingAddressLine1 ?? "",
      billingLine2: customer.billingAddressLine2 ?? "",
      billingCity: customer.billingCity ?? "",
      billingRegion: customer.billingRegion ?? "",
      billingPostalCode: customer.billingPostalCode ?? "",
      billingCountry: customer.billingCountry ?? "",
      shippingLine1: customer.shippingAddressLine1 ?? "",
      shippingLine2: customer.shippingAddressLine2 ?? "",
      shippingCity: customer.shippingCity ?? "",
      shippingRegion: customer.shippingRegion ?? "",
      shippingPostalCode: customer.shippingPostalCode ?? "",
      shippingCountry: customer.shippingCountry ?? "",
    });
    setError("");
    setNotice("");
  }

  async function changeOrderStatus(order: Order, status: Order["status"]) {
    setError("");
    setNotice("");
    try {
      await api.updateOrder(order.id, { status });
      if (status === "CANCELLED") setEditingOrderItem(null);
      await refresh();
      setNotice(`Order ${order.orderNumber} status updated.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update order status.");
    }
  }

  async function releaseOrder(order: Order) {
    if (order.status !== "OPEN" || order.releasedAt) return;
    if (!window.confirm(`Release order #${order.orderNumber}? Its details will become read-only.`)) return;
    setReleasingOrderId(order.id);
    setError("");
    setNotice("");
    setEditingOrderItem(null);
    setEditingSpecItemId(null);
    try {
      await api.releaseOrder(order.id);
      await refresh();
      await loadPhysicalTracking(order.id);
      setNotice(`Order #${order.orderNumber} was released.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not release the order.");
    } finally {
      setReleasingOrderId(null);
    }
  }

  function editOrderItem(orderId: string, item: OrderItem) {
    setEditingSpecItemId(null);
    setEditingOrderItem({
      orderId,
      itemId: item.id,
      quantity: String(item.quantity),
      unitPrice: item.unitPrice,
    });
    setError("");
    setNotice("");
  }

  async function saveOrderItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingOrderItem) return;
    setSavingOrderItem(true);
    setError("");
    setNotice("");
    try {
      await api.updateOrderItem(editingOrderItem.orderId, editingOrderItem.itemId, {
        quantity: Number(editingOrderItem.quantity),
        unitPrice: editingOrderItem.unitPrice,
      });
      setEditingOrderItem(null);
      await refresh();
      setNotice("Order item quantity and price updated.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update the order item.");
    } finally {
      setSavingOrderItem(false);
    }
  }

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCustomer) return;
    setSavingOrder(true);
    setError("");
    setNotice("");
    try {
      const created = await api.createOrder({
        customerId: selectedCustomer.id,
        dueDate,
        billingAddress: billingSnapshot,
        shippingAddress: shippingSnapshot,
        shippingContact,
        items: items.map((item, index) => {
          if (!item.glassUnit) throw new Error(`Add a glass specification for line ${index + 1}.`);
          return {
            description: item.description,
            quantity: Number(item.quantity),
            unitPrice: item.unitPrice,
            glassUnit: item.glassUnit,
          };
        }),
      });
      setItems([{ ...emptyItem }]);
      setEditingSpecDraftIndex(null);
      setDueDate("");
      await refresh();
      setNotice(`Order ${created.orderNumber} was created.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create order.");
    } finally {
      setSavingOrder(false);
    }
  }

  function updateItem(index: number, patch: Partial<ItemDraft>) {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  }

  const specificationsComplete = items.every((item) => item.glassUnit !== null)
    && editingSpecDraftIndex === null;

  if (sessionLoading) return <div className="loading">Checking staff session…</div>;
  if (!currentStaff) return <StaffLogin message={sessionMessage} onSignedIn={(user) => {
    setSessionMessage("");
    setLoading(true);
    setActiveView("orders");
    setCurrentStaff(user);
  }} />;

  const isAdministrator = currentStaff.role === "ADMINISTRATOR";
  const canManageStaff = isAdministrator || currentStaff.role === "SUPERVISOR";

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Glassworks home">
          <span className="brand-mark">G</span>
          <span>Glassworks <small>ORDER MANAGEMENT</small></span>
        </a>
        <nav className="topbar-nav" aria-label="Main navigation">
          <button type="button" className={activeView === "orders" ? "active" : ""} onClick={() => setActiveView("orders")}>Orders</button>
          <button type="button" className={activeView === "productionScans" ? "active" : ""} onClick={() => setActiveView("productionScans")}>Production scans</button>
          {isAdministrator && <button type="button" className={activeView === "catalogs" ? "active" : ""} onClick={() => setActiveView("catalogs")}>Glass catalogs</button>}
          {canManageStaff && <button type="button" className={activeView === "staff" ? "active" : ""} onClick={() => setActiveView("staff")}>Staff</button>}
          {canManageStaff && <button type="button" className={activeView === "productionSetup" ? "active" : ""} onClick={() => setActiveView("productionSetup")}>Production setup</button>}
        </nav>
        <StaffAccountMenu
          currentUser={currentStaff}
          onSignOut={() => void signOut()}
          onPasswordChanged={() => {
            setError("");
            setNotice("Your password was changed. Other active sessions were signed out.");
          }}
        />
      </header>

      <main className="page">
        <section className="intro">
          <div>
            <p className="eyebrow">WORKSPACE / {activeView === "orders" ? "ORDERS" : activeView === "catalogs" ? "GLASS CATALOGS" : activeView === "staff" ? "STAFF ACCOUNTS" : activeView === "productionScans" ? "PRODUCTION SCANS" : "PRODUCTION SETUP"}</p>
            <h1>{activeView === "orders" ? "Orders, with the glass details." : activeView === "catalogs" ? "Manage glass reference data." : activeView === "staff" ? "Manage staff access." : activeView === "productionScans" ? "Record production handoffs." : "Configure production workflow."}</h1>
            <p className="intro-copy">{activeView === "orders"
              ? isAdministrator ? "Review orders and manage customer, pricing, and glass-specification details." : "Review orders and their physical tracking details. Order changes are restricted to Administrators."
              : activeView === "catalogs" ? "Maintain the product and process catalogs used by glass-unit specifications."
                : activeView === "staff" ? "Create staff logins, assign departments, disable accounts, and reset passwords. Existing passwords are never displayed."
                  : activeView === "productionScans" ? "Scan physical pane or unit identifiers to record production status and department handoffs."
                    : "Set up departments and production steps with default work areas and delay targets."}</p>
          </div>
          {(activeView === "orders" || activeView === "catalogs") && <div className="intro-stat"><strong>{activeView === "orders" ? orders.length : glassCatalogs.length}</strong><span>{activeView === "orders" ? "orders on file" : "catalog entries"}</span></div>}
        </section>

        {error && <div className="alert error" role="alert">{error}</div>}
        {notice && <div className="alert success" role="status">{notice}</div>}
        {loading ? <div className="loading">Loading customer and order records…</div> : (
          activeView === "staff" ? (
            <StaffManager currentUser={currentStaff} />
          ) : activeView === "productionSetup" ? (
            <ProductionSetup />
          ) : activeView === "productionScans" ? (
            <ProductionScanWorkspace
              latestScanUpdate={latestScanUpdate}
              connectionVersion={scanConnectionVersion}
              isLiveConnected={scanStreamConnected}
            />
          ) : activeView === "catalogs" ? (
            <GlassCatalogManager entries={glassCatalogs} onChanged={() => void refresh()} />
          ) : <div className="workspace-grid">
            <section className="panel orders-panel">
              <div className="panel-heading">
                <div><p className="eyebrow">ORDER REGISTER</p><h2>Recent orders</h2></div>
                <span className="count-pill">{orders.length}</span>
              </div>
              {orders.length === 0 ? (
                <div className="empty-state"><span className="empty-icon">◇</span><strong>No orders yet</strong><p>Create a customer, then add your first order.</p></div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>ORDER</th><th>CUSTOMER</th><th>CREATED</th><th>DUE</th><th>STATUS</th><th className="align-right">TOTAL</th><th>DETAILS</th></tr></thead>
                    <tbody>{orders.map((order) => (
                      <Fragment key={order.id}>
                        <tr>
                          <td><strong className="order-number">#{order.orderNumber}</strong><span className="line-count">{order.items.length} line{order.items.length === 1 ? "" : "s"}</span></td>
                          <td>{order.customer.legalName}</td>
                          <td>{new Date(order.createdAt).toLocaleDateString()}</td>
                          <td>{order.dueDate ? new Date(`${order.dueDate}T00:00:00`).toLocaleDateString() : <span className="muted">—</span>}</td>
                          <td>{isAdministrator ? <select className={`status-select ${order.status.toLowerCase()}`} aria-label={`Order ${order.orderNumber} status`} value={order.status} disabled={Boolean(order.releasedAt && order.status === "CANCELLED")} onChange={(event) => void changeOrderStatus(order, event.target.value as Order["status"])}>
                            {order.releasedAt
                              ? <><option value="OPEN">Open</option><option value="CANCELLED">Cancelled</option></>
                              : <><option value="DRAFT">Draft</option><option value="OPEN">Open</option><option value="CANCELLED">Cancelled</option></>}
                          </select> : <span className={`status-select readonly ${order.status.toLowerCase()}`}>{order.status === "DRAFT" ? "Draft" : order.status === "OPEN" ? "Open" : "Cancelled"}</span>}</td>
                          <td className="align-right">{formatCurrency(order.totalPrice)}</td>
                          <td><button className="edit-button" type="button" aria-expanded={expandedOrderId === order.id} onClick={() => toggleOrderDetails(order)}>{expandedOrderId === order.id ? "Hide" : "Items"}</button></td>
                        </tr>
                        {expandedOrderId === order.id && <tr key={`${order.id}-details`} className="order-detail-row"><td colSpan={7}>
                          <div className="order-items-detail">
                            {!isAdministrator ? (
                              order.releasedAt ? <div className="release-info" role="status">
                                <strong>Released</strong>
                                <span>{new Date(order.releasedAt).toLocaleString()}</span>
                                <span>Order details are locked; checklist order may be adjusted before production starts by an Administrator.</span>
                              </div> : <p className="form-hint">This order has not been released.</p>
                            ) : order.releasedAt ? (
                              <div className="release-info" role="status">
                                <strong>Released</strong>
                                <span>{new Date(order.releasedAt).toLocaleString()}</span>
                                <span>Order details are locked. Checklist steps can be reordered before production starts.</span>
                              </div>
                            ) : order.status === "OPEN" ? (
                              <div className="release-controls">
                                <p>Review the order before releasing. Its details will be locked afterward.</p>
                                <button className="edit-button release-button" type="button" disabled={releasingOrderId === order.id} onClick={() => void releaseOrder(order)}>
                                  {releasingOrderId === order.id ? "Releasing…" : "Release order"}
                                </button>
                              </div>
                            ) : (
                              <p className="form-hint">{order.status === "DRAFT" ? "Change the order status to Open before releasing it." : "Cancelled orders cannot be released."}</p>
                            )}
                            {order.releasedAt && <OrderChecklistEditor
                              orderNumber={order.orderNumber}
                              steps={physicalTrackingByOrder[order.id]?.checklistSteps ?? noChecklistSteps}
                              isLoading={loadingTrackingOrderId === order.id}
                              canReorder={Boolean(physicalTrackingByOrder[order.id]?.canReorderChecklist) && order.status !== "CANCELLED"}
                              isAdministrator={isAdministrator}
                              isSaving={savingChecklistOrderId === order.id}
                              onSave={(stepIds) => saveChecklistOrder(order.id, stepIds)}
                            />}
                            {order.items.map((item) => <section className="order-item-detail" key={item.id}>
                            <div className="item-detail-heading">
                              <div>
                                <strong>Line {item.lineNumber}: {item.description}</strong>
                                <span>{item.quantity} unit{item.quantity === 1 ? "" : "s"} × {formatCurrency(item.unitPrice)} = {formatCurrency(item.lineTotal)}</span>
                              </div>
                              <div className="item-detail-actions">
                                {!isAdministrator && <span className="muted">Read-only access</span>}
                                {isAdministrator && <>
                                {order.releasedAt
                                  ? <span className="muted">Editing locked after release</span>
                                  : order.status === "CANCELLED"
                                  ? <span className="muted">Editing locked for cancelled orders</span>
                                  : <button className="edit-button" type="button" aria-expanded={editingOrderItem?.itemId === item.id} onClick={() => editingOrderItem?.itemId === item.id ? setEditingOrderItem(null) : editOrderItem(order.id, item)}>{editingOrderItem?.itemId === item.id ? "Close item editor" : "Edit quantity / price"}</button>}
                                {order.releasedAt
                                  ? <span className="muted">Specification locked after release</span>
                                  : <button className="edit-button" type="button" aria-expanded={editingSpecItemId === item.id} onClick={() => { setEditingOrderItem(null); setEditingSpecItemId(editingSpecItemId === item.id ? null : item.id); }}>{editingSpecItemId === item.id ? "Close specification" : item.glassUnit ? "Edit specification" : "Add specification"}</button>}
                                </>}
                              </div>
                            </div>
                            {isAdministrator && editingOrderItem?.itemId === item.id && <form className="item-edit-form form-stack" onSubmit={(event) => void saveOrderItem(event)}>
                              <div className="line-fields">
                                <label>Quantity<input required type="number" min="1" max="100000" step="1" value={editingOrderItem.quantity} onChange={(event) => setEditingOrderItem({ ...editingOrderItem, quantity: event.target.value })} /></label>
                                <label>Unit price<input required type="number" min="0" max="9999999999.99" step="0.01" value={editingOrderItem.unitPrice} onChange={(event) => setEditingOrderItem({ ...editingOrderItem, unitPrice: event.target.value })} /></label>
                              </div>
                              <p className="form-hint">The line total and order total will recalculate when saved.</p>
                              <div className="item-edit-actions">
                                <button className="primary-button" type="submit" disabled={savingOrderItem}>{savingOrderItem ? "Saving changes…" : "Save changes"}</button>
                                <button className="secondary-button" type="button" disabled={savingOrderItem} onClick={() => setEditingOrderItem(null)}>Cancel</button>
                              </div>
                            </form>}
                            {item.glassUnit ? <GlassUnitSummary unit={item.glassUnit} /> : <p className="form-hint">No structured glass specification has been saved for this order item yet.</p>}
                            {order.releasedAt && <PhysicalTrackingDisplay
                              lineNumber={item.lineNumber}
                              isLoading={loadingTrackingOrderId === order.id}
                              hasLoaded={physicalTrackingByOrder[order.id] !== undefined}
                              tracking={physicalTrackingByOrder[order.id]?.items.find((entry) => entry.id === item.id)}
                              onRetry={() => void loadPhysicalTracking(order.id)}
                            />}
                            {isAdministrator && editingSpecItemId === item.id && <GlassUnitEditor orderItemId={item.id} unit={item.glassUnit} catalogs={glassCatalogs} onSaved={() => void refresh()} />}
                          </section>)}
                          </div>
                        </td></tr>}
                      </Fragment>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </section>

            {isAdministrator && <section className="panel create-order-panel">
              <div className="panel-heading"><div><p className="eyebrow">NEW RECORD</p><h2>Create an order</h2></div><span className="panel-step">01</span></div>
              {customers.length === 0 ? (
                <div className="empty-inline">Add a customer first to create an order.</div>
              ) : (
                <form onSubmit={submitOrder} className="form-stack">
                  <label>Customer<select required value={selectedCustomerId} onChange={(event) => setSelectedCustomerId(event.target.value)}>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.legalName}</option>)}</select></label>
                  <label>Due date <span className="optional">optional</span><input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
                  <div className="section-rule"><span>ORDER ADDRESSES</span></div>
                  <OrderAddressForm title="Billing address snapshot" value={billingSnapshot} onChange={setBillingSnapshot} />
                  <OrderAddressForm title="Shipping address snapshot" value={shippingSnapshot} onChange={setShippingSnapshot} />
                  <div className="section-rule"><span>SHIPPING CONTACT</span></div>
                  <p className="form-hint">Prefilled from the customer’s default contact. Changes apply to this order only.</p>
                  <label>Contact name<input value={shippingContact.name} onChange={(event) => setShippingContact({ ...shippingContact, name: event.target.value })} /></label>
                  <div className="line-fields">
                    <label>Contact phone<input type="tel" value={shippingContact.phone} onChange={(event) => setShippingContact({ ...shippingContact, phone: event.target.value })} /></label>
                    <label>Contact email<input type="email" value={shippingContact.email} onChange={(event) => setShippingContact({ ...shippingContact, email: event.target.value })} /></label>
                  </div>
                  <div className="section-rule"><span>ORDER ITEMS</span><button type="button" className="text-button" onClick={() => setItems((current) => [...current, { ...emptyItem }])}>+ Add line</button></div>
                  <div className="order-lines">
                    {items.map((item, index) => (
                      <div className="order-line" key={index}>
                        <div className="line-title">
                          Line {index + 1}
                          {items.length > 1 && <button type="button" className="remove-button" aria-label={`Remove line ${index + 1}`} onClick={() => { setItems((current) => current.filter((_, itemIndex) => itemIndex !== index)); setEditingSpecDraftIndex(null); }}>×</button>}
                        </div>
                        <label>Glass make / description<input required maxLength={500} placeholder="e.g. Clear monolithic glass" value={item.description} onChange={(event) => updateItem(index, { description: event.target.value })} /></label>
                        <div className="line-fields">
                          <label>Quantity<input required type="number" min="1" step="1" value={item.quantity} onChange={(event) => updateItem(index, { quantity: Number(event.target.value) })} /></label>
                          <label>Unit price<input required type="number" min="0" step="0.01" value={item.unitPrice} placeholder="0.00" onChange={(event) => updateItem(index, { unitPrice: event.target.value })} /></label>
                        </div>
                        <div className={`item-specification-control ${item.glassUnit ? "complete" : "required"}`}>
                          <span>{item.glassUnit ? "Glass specification ready" : "Glass specification required"}</span>
                          <button
                            type="button"
                            className="edit-button"
                            aria-expanded={editingSpecDraftIndex === index}
                            onClick={() => setEditingSpecDraftIndex(editingSpecDraftIndex === index ? null : index)}
                          >
                            {editingSpecDraftIndex === index ? "Close editor" : item.glassUnit ? "Edit specification" : "Add specification"}
                          </button>
                        </div>
                        {editingSpecDraftIndex === index && (
                          <GlassUnitEditor
                            unit={null}
                            initialDraft={item.glassUnit}
                            catalogs={glassCatalogs}
                            onDraftSaved={(glassUnit) => {
                              updateItem(index, { glassUnit });
                              setEditingSpecDraftIndex(null);
                            }}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                  {!specificationsComplete && <p className="form-hint">Add a valid glass specification to every order item before creating the order.</p>}
                  <div className="total-row"><span>Calculated order total</span><strong>{formatCurrency(draftTotal.toFixed(2))}</strong></div>
                  <button className="primary-button" disabled={savingOrder || !selectedCustomerId || !specificationsComplete}>{savingOrder ? "Creating order…" : "Create order"}<span>→</span></button>
                </form>
              )}
            </section>}

            {isAdministrator && <section className="panel customer-panel">
              <div className="panel-heading"><div><p className="eyebrow">CUSTOMER DIRECTORY</p><h2>Add a customer</h2></div><span className="panel-step">02</span></div>
              <form onSubmit={submitCustomer} className="form-stack">
                <label>Company legal name<input required maxLength={200} value={customerForm.legalName} onChange={(event) => setCustomerForm({ ...customerForm, legalName: event.target.value })} placeholder="Company, Inc." /></label>
                <div className="line-fields">
                  <label>Company phone<input type="tel" value={customerForm.phone} onChange={(event) => setCustomerForm({ ...customerForm, phone: event.target.value })} /></label>
                  <label>Company email<input type="email" value={customerForm.email} onChange={(event) => setCustomerForm({ ...customerForm, email: event.target.value })} /></label>
                </div>
                <div className="section-rule"><span>DEFAULT CONTACT</span></div>
                <label>Contact name<input required maxLength={150} value={customerForm.contactName} onChange={(event) => setCustomerForm({ ...customerForm, contactName: event.target.value })} /></label>
                <div className="line-fields">
                  <label>Contact phone<input type="tel" value={customerForm.contactPhone} onChange={(event) => setCustomerForm({ ...customerForm, contactPhone: event.target.value })} /></label>
                  <label>Contact email<input type="email" value={customerForm.contactEmail} onChange={(event) => setCustomerForm({ ...customerForm, contactEmail: event.target.value })} /></label>
                </div>
                <div className="line-fields">
                  <label>Role / title <span className="optional">optional</span><input value={customerForm.contactRole} onChange={(event) => setCustomerForm({ ...customerForm, contactRole: event.target.value })} /></label>
                  <label>Contact notes <span className="optional">optional</span><input value={customerForm.contactNotes} onChange={(event) => setCustomerForm({ ...customerForm, contactNotes: event.target.value })} /></label>
                </div>
                <div className="section-rule"><span>DEFAULT ADDRESSES</span></div>
                <AddressForm title="Billing address" prefix="billing" form={customerForm} setForm={setCustomerForm} />
                <AddressForm title="Shipping address" prefix="shipping" form={customerForm} setForm={setCustomerForm} />
                <div className="form-actions">
                  <button className="primary-button" disabled={savingCustomer}>{savingCustomer ? "Saving customer…" : editingCustomerId ? "Update customer" : "Save customer"}<span>→</span></button>
                  {editingCustomerId && <button type="button" className="secondary-button" onClick={() => { setEditingCustomerId(null); setCustomerForm(emptyCustomer); }}>Cancel edit</button>}
                </div>
              </form>
            </section>}

            <section className="panel directory-panel">
              <div className="panel-heading"><div><p className="eyebrow">SAVED ACCOUNTS</p><h2>Customers</h2></div><span className="count-pill">{customers.length}</span></div>
              {customers.length === 0 ? <p className="muted">Customer accounts will appear here.</p> : (
                <ul className="customer-list">{customers.map((customer) => <li key={customer.id}><span className="customer-avatar">{customer.legalName.slice(0, 1).toUpperCase()}</span><span className="customer-info"><strong>{customer.legalName}</strong><small>{customer.contact?.name ?? "No default contact"}{customer.email ? ` · ${customer.email}` : ""}</small></span>{isAdministrator && <button type="button" className="edit-button" onClick={() => editCustomer(customer)}>Edit</button>}</li>)}</ul>
              )}
            </section>
          </div>
        )}
        <footer>Glassworks Order Management <span>·</span> Staff access enabled</footer>
      </main>
    </div>
  );
}

type OrderAddressFormProps = {
  title: string;
  value: ReturnType<typeof customerAddress>;
  onChange: (value: ReturnType<typeof customerAddress>) => void;
};

function OrderAddressForm({ title, value, onChange }: OrderAddressFormProps) {
  return (
    <fieldset className="address-group">
      <legend>{title}</legend>
      <label>Street address<input value={value.line1} onChange={(event) => onChange({ ...value, line1: event.target.value })} /></label>
      <label>Address line 2<input value={value.line2} onChange={(event) => onChange({ ...value, line2: event.target.value })} /></label>
      <div className="address-fields">
        <label>City<input value={value.city} onChange={(event) => onChange({ ...value, city: event.target.value })} /></label>
        <label>State / region<input value={value.region} onChange={(event) => onChange({ ...value, region: event.target.value })} /></label>
        <label>Postal code<input value={value.postalCode} onChange={(event) => onChange({ ...value, postalCode: event.target.value })} /></label>
        <label>Country<input value={value.country} onChange={(event) => onChange({ ...value, country: event.target.value })} /></label>
      </div>
    </fieldset>
  );
}

function GlassUnitSummary({ unit }: { unit: GlassUnit }) {
  const constructionLabel = unit.construction.toLowerCase().replaceAll("_", " ");
  return (
    <div className="glass-unit-summary">
      <p><strong>{unit.overallWidth} × {unit.overallHeight} in</strong> · {constructionLabel}</p>
      <div className="pane-summary-list">{unit.panes.map((pane) => <div key={pane.id}>
        <strong>Pane {pane.position}: {pane.glassProduct.name}</strong>
        <span>{formatInches(pane.width)} × {formatInches(pane.height)} × {formatInches(pane.thickness)} · {pane.heatTreatment.toLowerCase().replaceAll("_", " ")}{pane.hasHoles ? " · holes" : ""}{pane.flatPolish ? " · flat polish" : ""}{pane.bevel ? " · bevel" : ""}</span>
        {pane.glassProduct.hasLowESide && <small>Low-E side: {pane.lowESide ? `Side ${pane.lowESide}` : "not specified"}</small>}
        <small>{pane.surfaces.map((surface) => `Surface ${pane.position * 2 - (surface.side === "A" ? 1 : 0)} (${surface.side}): ${surface.treatments.map((treatment) => treatment.treatment.name).join(", ") || "no treatments"}`).join(" · ")}</small>
      </div>)}</div>
      {unit.interlayers.length > 0 && <p><strong>Interlayers:</strong> {unit.interlayers.map((layer) => `Gap ${layer.gapNumber}, sheet ${layer.sheetNumber}: ${layer.material.name}, ${layer.color.name}, ${layer.thickness} in${layer.brand ? ` (${layer.brand})` : ""}`).join(" · ")}</p>}
      {unit.cavities.length > 0 && <p><strong>Cavities:</strong> {unit.cavities.map((cavity) => `Gap ${cavity.gapNumber}: ${formatInches(cavity.width)}, ${cavity.spacerType.name} (${cavity.spacerColor.name})${cavity.gasFilled ? ", gas-filled" : ""}`).join(" · ")}</p>}
      {unit.notes && <p><strong>Notes:</strong> {unit.notes}</p>}
    </div>
  );
}

type AddressFormProps = {
  title: string;
  prefix: "billing" | "shipping";
  form: CustomerForm;
  setForm: (form: CustomerForm) => void;
};

function AddressForm({ title, prefix, form, setForm }: AddressFormProps) {
  const field = (name: "Line1" | "Line2" | "City" | "Region" | "PostalCode" | "Country") => `${prefix}${name}` as keyof CustomerForm;
  return (
    <fieldset className="address-group">
      <legend>{title}</legend>
      <label>Street address<input value={form[field("Line1")]} onChange={(event) => setForm({ ...form, [field("Line1")]: event.target.value })} /></label>
      <label>Address line 2<input value={form[field("Line2")]} onChange={(event) => setForm({ ...form, [field("Line2")]: event.target.value })} /></label>
      <div className="address-fields">
        <label>City<input value={form[field("City")]} onChange={(event) => setForm({ ...form, [field("City")]: event.target.value })} /></label>
        <label>State / region<input value={form[field("Region")]} onChange={(event) => setForm({ ...form, [field("Region")]: event.target.value })} /></label>
        <label>Postal code<input value={form[field("PostalCode")]} onChange={(event) => setForm({ ...form, [field("PostalCode")]: event.target.value })} /></label>
        <label>Country<input value={form[field("Country")]} onChange={(event) => setForm({ ...form, [field("Country")]: event.target.value })} /></label>
      </div>
    </fieldset>
  );
}
