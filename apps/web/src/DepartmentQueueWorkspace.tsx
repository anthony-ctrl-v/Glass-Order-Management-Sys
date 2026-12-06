import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { DepartmentQueues, DepartmentQueueTask, ProductionTaskStatus } from "./types";

type DepartmentQueueWorkspaceProps = {
  latestScanUpdate: { orderId: string; sequence: number } | null;
  connectionVersion: number;
  isLiveConnected: boolean;
  onAsOfChange: (value: string) => void;
};

const statusLabels: Record<ProductionTaskStatus, string> = {
  PENDING: "Ready to start",
  RECEIVED: "Received",
  STAGED: "Staged",
  IN_PROGRESS: "In progress",
  READY: "Ready",
};

function taskStatusLabel(task: DepartmentQueueTask) {
  if (task.status === "PENDING" && task.availableActions.includes("RECEIVED")) return "Ready to receive";
  if (task.status === "STAGED" && task.latestAction === "STAGED_FOR_NEXT_DEPARTMENT") return "Awaiting receipt";
  return statusLabels[task.status];
}

function formatQueueTaskDate(value: string) {
  return new Date(value).toLocaleString();
}

function formatDueDate(value: string) {
  return new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString();
}

export function DepartmentQueueWorkspace({
  latestScanUpdate,
  connectionVersion,
  isLiveConnected,
  onAsOfChange,
}: DepartmentQueueWorkspaceProps) {
  const [queues, setQueues] = useState<DepartmentQueues | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [copyError, setCopyError] = useState("");
  const [copiedBarcode, setCopiedBarcode] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const lastHandledScanSequence = useRef(latestScanUpdate?.sequence ?? 0);
  const lastHandledConnectionVersion = useRef(connectionVersion);

  const loadQueues = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setIsLoading(true);
    setError("");
    try {
      const currentQueues = await api.productionQueues();
      if (sequence === requestSequence.current) {
        setQueues(currentQueues);
        onAsOfChange(currentQueues.asOf);
      }
    } catch (caught) {
      if (sequence === requestSequence.current) {
        setError(caught instanceof Error ? caught.message : "Could not load department queues.");
      }
    } finally {
      if (sequence === requestSequence.current) setIsLoading(false);
    }
  }, [onAsOfChange]);

  const copyBarcode = async (identifier: string) => {
    setCopyError("");
    try {
      await navigator.clipboard.writeText(identifier);
      setCopiedBarcode(identifier);
    } catch (caught) {
      setCopiedBarcode(null);
      setCopyError(caught instanceof Error
        ? `Could not copy barcode: ${caught.message}`
        : "Could not copy barcode.");
    }
  };

  useEffect(() => {
    void loadQueues();
  }, [loadQueues]);

  useEffect(() => {
    const hasNewScanUpdate = latestScanUpdate !== null
      && latestScanUpdate.sequence > lastHandledScanSequence.current;
    const hasNewConnection = connectionVersion > lastHandledConnectionVersion.current;
    if (!hasNewScanUpdate && !hasNewConnection) return;
    if (hasNewScanUpdate && latestScanUpdate) lastHandledScanSequence.current = latestScanUpdate.sequence;
    if (hasNewConnection) lastHandledConnectionVersion.current = connectionVersion;
    void loadQueues();
  }, [latestScanUpdate?.sequence, connectionVersion, loadQueues]);

  useEffect(() => {
    const interval = window.setInterval(() => void loadQueues(), 60_000);
    return () => window.clearInterval(interval);
  }, [loadQueues]);

  return (
    <section className="panel department-queues-panel">
      <div className="panel-heading department-queues-heading">
        <div className="department-queue-controls">
          <span className={`queue-connection ${isLiveConnected ? "connected" : ""}`}>
            {isLiveConnected ? "Live updates connected" : "Reconnecting to live updates…"}
          </span>
          <button className="edit-button" type="button" disabled={isLoading} onClick={() => void loadQueues()}>
            {isLoading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>
      <p className="form-hint">Available work appears when its previous production steps are complete. Late flags count weekdays only and reset with each scan.</p>
      {error && <div className="alert error" role="alert">{error}</div>}
      {copyError && <div className="alert error" role="alert">{copyError}</div>}
      {!queues && isLoading ? <div className="loading">Loading department queues…</div> : !queues ? null : (
        queues.departments.length === 0 ? (
          <div className="empty-state"><strong>No departments assigned</strong><p>Ask an Administrator or Supervisor to assign your account to a production department.</p></div>
        ) : (
          <div className="department-queue-grid">
            {queues.departments.map((department) => {
              const lateOrderCount = new Set(
                department.tasks.filter(({ isLate }) => isLate).map(({ orderId }) => orderId),
              ).size;
              return <section className="department-queue-card" key={department.id} aria-labelledby={`queue-${department.id}`}>
                <div className="department-queue-card-heading">
                  <div>
                    <h3 id={`queue-${department.id}`}>{department.name}</h3>
                    <span>{department.tasks.length} available or active</span>
                  </div>
                  <span className={`queue-late-count${lateOrderCount > 0 ? " late" : ""}`}>
                    {lateOrderCount === 0
                      ? "On target"
                      : `${lateOrderCount} late order${lateOrderCount === 1 ? "" : "s"}`}
                  </span>
                </div>
                {department.tasks.length === 0 ? (
                  <p className="department-queue-empty">No work is ready or in progress.</p>
                ) : (
                  <ul className="department-queue-list">
                    {department.tasks.map((task) => (
                      <li className={`department-queue-task${task.isLate ? " late" : ""}`} key={task.id}>
                        <div className="queue-task-heading">
                          <div>
                            <span className="eyebrow">ORDER #{task.orderNumber}</span>
                            <strong>{task.targetLabel}</strong>
                          </div>
                          <span className={`task-status ${task.status.toLowerCase().replaceAll("_", "-")}${task.isLate ? " late" : ""}`}>
                            {taskStatusLabel(task)}
                          </span>
                        </div>
                        <p className="queue-task-description">{task.orderItemDescription}</p>
                        <strong className="queue-task-step">
                          {task.stepName}{task.detailSnapshot ? ` · ${task.detailSnapshot}` : ""}
                        </strong>
                        <div className="queue-barcode">
                          <code>{task.targetIdentifier}</code>
                          <button
                            className="copy-barcode-button"
                            type="button"
                            aria-label={copiedBarcode === task.targetIdentifier ? "Barcode copied" : "Copy barcode"}
                            title={copiedBarcode === task.targetIdentifier ? "Copied" : "Copy barcode"}
                            onClick={() => void copyBarcode(task.targetIdentifier)}
                          >
                            {copiedBarcode === task.targetIdentifier ? (
                              <svg viewBox="0 0 16 16" aria-hidden="true">
                                <path d="m3 8 3.2 3.2L13 4.5" />
                              </svg>
                            ) : (
                              <svg viewBox="0 0 16 16" aria-hidden="true">
                                <rect x="5" y="4" width="8" height="10" rx="1.5" />
                                <path d="M10 4V2.8A.8.8 0 0 0 9.2 2H3.8a.8.8 0 0 0-.8.8v8.4a.8.8 0 0 0 .8.8H5" />
                              </svg>
                            )}
                          </button>
                        </div>
                        <div className="queue-task-meta">
                          <span>
                            {task.elapsedWorkdays === null
                              ? `${task.delayTargetWorkdays} workday target`
                              : `${task.elapsedWorkdays} of ${task.delayTargetWorkdays} workdays elapsed`}
                          </span>
                          {task.orderDueDate && <span>Due {formatDueDate(task.orderDueDate)}</span>}
                        </div>
                        {task.isOrderPastDue ? (
                          <p className="queue-late-message">Order is past due</p>
                        ) : task.isLate && task.elapsedWorkdays !== null ? (
                          <p className="queue-late-message">
                            Late by {task.elapsedWorkdays - task.delayTargetWorkdays} workday{task.elapsedWorkdays - task.delayTargetWorkdays === 1 ? "" : "s"}
                          </p>
                        ) : null}
                        {task.latestActivityAt && <small className="queue-last-activity">Last scan {formatQueueTaskDate(task.latestActivityAt)}</small>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>;
            })}
          </div>
        )
      )}
    </section>
  );
}
