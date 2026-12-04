import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "./api";
import type { ProductionScanAction, ProductionScanLookup, ProductionTaskStatus } from "./types";

type ProductionScanWorkspaceProps = {
  latestScanUpdate: { orderId: string; sequence: number } | null;
  connectionVersion: number;
  isLiveConnected: boolean;
};

const statusLabels: Record<ProductionTaskStatus, string> = {
  PENDING: "Not started",
  RECEIVED: "Received",
  STAGED: "Staged",
  IN_PROGRESS: "In progress",
  READY: "Ready",
};

const actionLabels: Record<ProductionScanAction, string> = {
  RECEIVED: "Mark received",
  STAGED: "Mark staged",
  IN_PROGRESS: "Start work",
  READY: "Mark ready",
  STAGED_FOR_NEXT_DEPARTMENT: "Stage at next department",
};

export function ProductionScanWorkspace({
  latestScanUpdate,
  connectionVersion,
  isLiveConnected,
}: ProductionScanWorkspaceProps) {
  const [identifier, setIdentifier] = useState("");
  const [lookup, setLookup] = useState<ProductionScanLookup | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const identifierInput = useRef<HTMLInputElement>(null);
  const lastHandledScanSequence = useRef(latestScanUpdate?.sequence ?? 0);
  const lastHandledConnectionVersion = useRef(connectionVersion);

  async function findIdentifier(value: string) {
    const normalized = value.trim();
    if (!normalized) return;
    setIsLoading(true);
    setError("");
    try {
      setLookup(await api.lookupProductionScan(normalized));
      setIdentifier(normalized);
    } catch (caught) {
      setLookup(null);
      setError(caught instanceof Error ? caught.message : "Could not find that physical identifier.");
    } finally {
      setIsLoading(false);
      identifierInput.current?.focus();
    }
  }

  async function submitLookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await findIdentifier(identifier);
  }

  async function updateTask(taskId: string, action: ProductionScanAction) {
    if (!lookup || savingTaskId) return;
    setSavingTaskId(taskId);
    setError("");
    try {
      await api.recordProductionScan({ identifier: lookup.identifier, taskId, action });
      await findIdentifier(lookup.identifier);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not record the production scan.");
    } finally {
      setSavingTaskId(null);
      identifierInput.current?.focus();
    }
  }

  useEffect(() => {
    if (!lookup) return;
    const hasNewScanUpdate = latestScanUpdate?.orderId === lookup.orderId
      && latestScanUpdate.sequence > lastHandledScanSequence.current;
    const hasNewConnection = connectionVersion > lastHandledConnectionVersion.current;
    if (!hasNewScanUpdate && !hasNewConnection) return;
    if (hasNewScanUpdate && latestScanUpdate) lastHandledScanSequence.current = latestScanUpdate.sequence;
    if (hasNewConnection) lastHandledConnectionVersion.current = connectionVersion;

    let active = true;
    setIsLoading(true);
    void api.lookupProductionScan(lookup.identifier)
      .then((updatedLookup) => {
        if (active) setLookup(updatedLookup);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Could not refresh the scanned item.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [latestScanUpdate?.orderId, latestScanUpdate?.sequence, connectionVersion, lookup?.identifier, lookup?.orderId]);

  return (
    <section className="panel production-scan-panel">
      <div className="panel-heading">
        <div><p className="eyebrow">PRODUCTION WORKFLOW</p><h2>Scan a pane or unit</h2></div>
        <span className="count-pill">{isLiveConnected ? "Live updates connected" : "Reconnecting to live updates…"}</span>
      </div>
      <p className="form-hint">Scan the physical identifier with a barcode scanner or enter it below. Then choose the checklist task and record its status.</p>
      <form className="production-scan-form" onSubmit={(event) => void submitLookup(event)}>
        <label htmlFor="production-scan-identifier">Unit or pane identifier</label>
        <div className="production-scan-input-row">
          <input
            id="production-scan-identifier"
            ref={identifierInput}
            autoComplete="off"
            autoFocus
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            placeholder="Example: 123-1-1"
          />
          <button className="edit-button" type="submit" disabled={isLoading || !identifier.trim()}>
            {isLoading ? "Loading…" : "Find item"}
          </button>
        </div>
      </form>
      {error && <div className="alert error" role="alert">{error}</div>}
      {lookup && <section className="production-scan-result" aria-live="polite">
        <div className="scan-result-heading">
          <div>
            <p className="eyebrow">ORDER #{lookup.orderNumber}</p>
            <h3>{lookup.kind === "PANE" ? `Pane ${lookup.panePosition}` : `Unit ${lookup.unitNumber}`}</h3>
          </div>
          <code>{lookup.identifier}</code>
        </div>
        {lookup.tasks.length === 0 ? (
          <p className="form-hint">No checklist tasks were found for this physical item.</p>
        ) : (
          <ol className="production-scan-task-list">
            {lookup.tasks.map((task) => {
              const latestEvent = task.scanEvents[0];
              const isStagedForDepartment = task.status === "STAGED"
                && latestEvent?.action === "STAGED_FOR_NEXT_DEPARTMENT";
              return <li key={task.id}>
                <div className="production-scan-task-heading">
                  <div>
                    <strong>{task.checklistStep.nameSnapshot}{task.detailSnapshot ? ` — ${task.detailSnapshot}` : ""}</strong>
                    <small>{task.targetLabel} · {task.checklistStep.departmentNameSnapshot}</small>
                  </div>
                  <span className={`task-status ${task.status.toLowerCase().replaceAll("_", "-")}`}>
                    {isStagedForDepartment
                      ? `Staged at ${task.checklistStep.departmentNameSnapshot}`
                      : statusLabels[task.status]}
                  </span>
                </div>
                {latestEvent && <p className="last-scan">
                  Last updated by {latestEvent.staffNameSnapshot} · {new Date(latestEvent.createdAt).toLocaleString()}
                </p>}
                {(task.availableActions.length > 0 || (task.canStageForNextDepartment && !task.waitingForPreviousWork)) && (
                  <div className="production-scan-actions">
                    {task.availableActions.map((action) => <button
                      key={action}
                      className={action === "READY" ? "primary-button" : "edit-button"}
                      type="button"
                      disabled={savingTaskId !== null}
                      onClick={() => void updateTask(task.id, action)}
                    >
                      {savingTaskId === task.id ? "Saving…" : actionLabels[action]}
                    </button>)}
                    {task.canStageForNextDepartment && !task.waitingForPreviousWork && <button
                      className="edit-button"
                      type="button"
                      disabled={savingTaskId !== null}
                      onClick={() => void updateTask(task.id, "STAGED_FOR_NEXT_DEPARTMENT")}
                    >
                      {savingTaskId === task.id
                        ? "Saving…"
                        : `Stage at ${task.checklistStep.departmentNameSnapshot}`}
                    </button>}
                  </div>
                )}
                {task.canUpdate && task.availableActions.length === 0 && !task.canStageForNextDepartment && (
                  task.waitingForPreviousWork
                    ? <p className="form-hint">Waiting for the previous production work to be marked Ready.</p>
                    : <p className="form-hint">This task is complete; no further status changes are available.</p>
                )}
                {task.canStageForNextDepartment && task.waitingForPreviousWork && (
                  <p className="form-hint">Waiting for the previous production work to be marked Ready.</p>
                )}
                {!task.canUpdate && !task.canStageForNextDepartment && (
                  <p className="form-hint">
                    Your account cannot make changes to this {task.checklistStep.departmentNameSnapshot} task.
                  </p>
                )}
                {task.scanEvents.length > 0 && <details className="scan-history">
                  <summary>Scan history ({task.scanEvents.length})</summary>
                  <ol>
                    {task.scanEvents.map((event) => <li key={event.id ?? `${event.createdAt}-${event.action}`}>
                      <strong>{actionLabels[event.action]}</strong>
                      <span>{event.staffNameSnapshot} · {new Date(event.createdAt).toLocaleString()}</span>
                      <small>Scanned {event.scannedIdentifier}</small>
                    </li>)}
                  </ol>
                </details>}
              </li>;
            })}
          </ol>
        )}
      </section>}
    </section>
  );
}
