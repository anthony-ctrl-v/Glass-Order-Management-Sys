import { useEffect, useState, type FormEvent } from "react";
import { api } from "./api";
import type { Department, ProductionStepType } from "./types";

const stepCodeLabels: Record<string, string> = {
  CUTTING: "Cutting",
  HEAT_TREATMENT: "Heat treatment",
  DRILLING: "Hole drilling",
  SURFACE_TREATMENT: "Surface treatment",
  EDGE_WORK: "Edge work",
  PAINTING: "Painting",
  LAMINATION: "Lamination",
  INSULATION: "Insulation",
};

type ProductionStepEditorProps = {
  step: ProductionStepType;
  departments: Department[];
  canSelectPaneHeatTreatment: boolean;
  onSaved: (step: ProductionStepType) => void;
};

function parsePaneHeatTreatment(value: string): ProductionStepType["paneHeatTreatment"] {
  if (value === "TEMPERED" || value === "HEAT_STRENGTHENED") return value;
  return null;
}

function ProductionStepEditor({ step, departments, canSelectPaneHeatTreatment, onSaved }: ProductionStepEditorProps) {
  const [name, setName] = useState(step.name);
  const [paneHeatTreatment, setPaneHeatTreatment] = useState(step.paneHeatTreatment);
  const [departmentId, setDepartmentId] = useState(step.defaultDepartmentId);
  const [delayTargetWorkdays, setDelayTargetWorkdays] = useState(String(step.delayTargetWorkdays));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setName(step.name);
    setPaneHeatTreatment(step.paneHeatTreatment);
    setDepartmentId(step.defaultDepartmentId);
    setDelayTargetWorkdays(String(step.delayTargetWorkdays));
  }, [step]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await api.updateProductionStep(step.id, {
        name,
        paneHeatTreatment,
        defaultDepartmentId: departmentId,
        delayTargetWorkdays: Number(delayTargetWorkdays),
      });
      onSaved(updated);
      setNotice("Step settings saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save this step.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="production-step-entry">
      <div className="production-step-heading">
        <strong>{step.name}</strong>
        <span>{stepCodeLabels[step.code] ?? "Custom step"} · Position {step.sortOrder}</span>
      </div>
      <form className="production-step-form" onSubmit={(event) => void save(event)}>
        <label>Step name<input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
        {canSelectPaneHeatTreatment && <label>Applies to heat treatment<select value={paneHeatTreatment ?? ""} onChange={(event) => setPaneHeatTreatment(parsePaneHeatTreatment(event.target.value))}>
            <option value="">Not treatment-specific</option>
            <option value="TEMPERED">Tempered panes</option>
            <option value="HEAT_STRENGTHENED">Heat-strengthened panes</option>
          </select></label>}
        <label>Default department<select required value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
          {departments.map((department) => <option value={department.id} key={department.id}>{department.name}</option>)}
        </select></label>
        <label>Delay target (working days)<input required type="number" min={1} max={365} value={delayTargetWorkdays} onChange={(event) => setDelayTargetWorkdays(event.target.value)} /></label>
        <button className="edit-button" type="submit" disabled={saving}>{saving ? "Saving…" : "Save step"}</button>
      </form>
      {error && <div className="alert error" role="alert">{error}</div>}
      {notice && <div className="alert success" role="status">{notice}</div>}
    </li>
  );
}

export function ProductionSetup() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [steps, setSteps] = useState<ProductionStepType[]>([]);
  const [departmentName, setDepartmentName] = useState("");
  const [editingDepartmentId, setEditingDepartmentId] = useState<string | null>(null);
  const [editingDepartmentName, setEditingDepartmentName] = useState("");
  const [creatingStep, setCreatingStep] = useState(false);
  const [stepName, setStepName] = useState("");
  const [stepPaneHeatTreatment, setStepPaneHeatTreatment] = useState<ProductionStepType["paneHeatTreatment"]>(null);
  const [stepDepartmentId, setStepDepartmentId] = useState("");
  const [stepDelayTargetWorkdays, setStepDelayTargetWorkdays] = useState("1");
  const [stepAfterId, setStepAfterId] = useState("");
  const [savingStep, setSavingStep] = useState(false);
  const [stepError, setStepError] = useState("");
  const [stepNotice, setStepNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingDepartment, setSavingDepartment] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const stepScopes = new Map<string, "PANE" | "UNIT">();
  let inheritedScope: "PANE" | "UNIT" = "PANE";
  for (const step of [...steps].sort((left, right) => left.sortOrder - right.sortOrder)) {
    const scope: "PANE" | "UNIT" = step.code === "LAMINATION" || step.code === "INSULATION"
      ? "UNIT"
      : step.code.startsWith("CUSTOM_")
        ? inheritedScope
        : "PANE";
    stepScopes.set(step.id, scope);
    inheritedScope = scope;
  }

  async function refresh() {
    setError("");
    try {
      const [departmentRows, stepRows] = await Promise.all([api.productionDepartments(), api.productionSteps()]);
      setDepartments(departmentRows);
      setSteps(stepRows);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load production setup.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function createDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingDepartment(true);
    setError("");
    setNotice("");
    try {
      await api.createProductionDepartment(departmentName);
      setDepartmentName("");
      await refresh();
      setNotice("Department added.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add this department.");
    } finally {
      setSavingDepartment(false);
    }
  }

  async function createStep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingStep(true);
    setStepError("");
    setStepNotice("");
    try {
      const step = await api.createProductionStep({
        name: stepName,
        paneHeatTreatment: stepPaneHeatTreatment,
        defaultDepartmentId: stepDepartmentId,
        delayTargetWorkdays: Number(stepDelayTargetWorkdays),
        afterStepId: stepAfterId || null,
      });
      setStepName("");
      setStepPaneHeatTreatment(null);
      setStepDepartmentId("");
      setStepDelayTargetWorkdays("1");
      setStepAfterId(step.id);
      setCreatingStep(false);
      await refresh();
      setStepNotice(`${step.name} was added to the standard sequence for future orders.`);
    } catch (caught) {
      setStepError(caught instanceof Error ? caught.message : "Could not add this production step.");
    } finally {
      setSavingStep(false);
    }
  }

  function updateStepTreatment(value: string) {
    const treatment = parsePaneHeatTreatment(value);
    setStepPaneHeatTreatment(treatment);
    if (treatment) {
      const currentScope = stepScopes.get(stepAfterId) ?? "PANE";
      if (currentScope !== "PANE") {
        const heatTreatmentStep = steps.find(({ code }) => code === "HEAT_TREATMENT");
        const lastPaneStep = [...steps].reverse().find(({ id }) => stepScopes.get(id) === "PANE");
        setStepAfterId(heatTreatmentStep?.id ?? lastPaneStep?.id ?? "");
      }
    }
  }

  async function saveDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingDepartmentId) return;
    setSavingDepartment(true);
    setError("");
    setNotice("");
    try {
      await api.updateProductionDepartment(editingDepartmentId, editingDepartmentName);
      setEditingDepartmentId(null);
      setEditingDepartmentName("");
      await refresh();
      setNotice("Department updated.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update this department.");
    } finally {
      setSavingDepartment(false);
    }
  }

  async function deleteDepartment(department: Department) {
    if (!window.confirm(`Delete the ${department.name} department? Departments used by staff or production steps cannot be deleted.`)) return;
    setError("");
    setNotice("");
    try {
      await api.deleteProductionDepartment(department.id);
      await refresh();
      setNotice(`${department.name} department deleted.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete this department.");
    }
  }

  function updateStep(updated: ProductionStepType) {
    setSteps((current) => current.map((step) => step.id === updated.id ? updated : step));
  }

  return (
    <div className="production-setup-layout">
      <section className="panel">
        <div className="panel-heading">
          <div><p className="eyebrow">WORK AREAS</p><h2>Departments</h2></div>
          <span className="count-pill">{departments.length}</span>
        </div>
        {error && <div className="alert error" role="alert">{error}</div>}
        {notice && <div className="alert success" role="status">{notice}</div>}
        <form className="department-create-form form-stack" onSubmit={(event) => void createDepartment(event)}>
          <label>New department<input required maxLength={120} value={departmentName} onChange={(event) => setDepartmentName(event.target.value)} /></label>
          <button className="edit-button" type="submit" disabled={savingDepartment}>{savingDepartment ? "Adding…" : "Add department"}</button>
        </form>
        {loading ? <div className="loading">Loading departments…</div> : (
          <ul className="department-list">{departments.map((department) => <li key={department.id}>
            {editingDepartmentId === department.id ? (
              <form className="department-edit-form" onSubmit={(event) => void saveDepartment(event)}>
                <input aria-label="Department name" required maxLength={120} value={editingDepartmentName} onChange={(event) => setEditingDepartmentName(event.target.value)} />
                <button className="edit-button" type="submit" disabled={savingDepartment}>{savingDepartment ? "Saving…" : "Save"}</button>
                <button className="edit-button" type="button" onClick={() => setEditingDepartmentId(null)}>Cancel</button>
              </form>
            ) : <>
              <strong>{department.name}</strong>
              <div className="department-actions">
                <button className="edit-button" type="button" onClick={() => {
                  setEditingDepartmentId(department.id);
                  setEditingDepartmentName(department.name);
                  setError("");
                  setNotice("");
                }}>Edit</button>
                <button className="edit-button" type="button" onClick={() => void deleteDepartment(department)}>Delete</button>
              </div>
            </>}
          </li>)}</ul>
        )}
      </section>
      <section className="panel production-steps-panel">
        <div className="panel-heading">
          <div><p className="eyebrow">CHECKLIST DEFAULTS</p><h2>Production steps</h2></div>
          <div className="production-step-actions">
            <span className="count-pill">{steps.length}</span>
            <button
              className="edit-button"
              type="button"
              aria-expanded={creatingStep}
              aria-controls="production-step-create-form"
              disabled={loading}
              onClick={() => {
                setCreatingStep((current) => !current);
                setStepAfterId(steps.at(-1)?.id ?? "");
                setStepPaneHeatTreatment(null);
                setStepDepartmentId("");
                setStepError("");
                setStepNotice("");
              }}
            >{creatingStep ? "Cancel" : "Add step"}</button>
          </div>
        </div>
        <p className="form-hint production-steps-hint">Configure standard step defaults. New steps join the sequence used for future orders.</p>
        {stepError && <div className="alert error" role="alert">{stepError}</div>}
        {stepNotice && <div className="alert success" role="status">{stepNotice}</div>}
        {creatingStep && <form id="production-step-create-form" className="production-step-create-form" onSubmit={(event) => void createStep(event)}>
          <label>Step name<input required maxLength={120} value={stepName} onChange={(event) => setStepName(event.target.value)} /></label>
          <label>Applies to heat treatment<select value={stepPaneHeatTreatment ?? ""} onChange={(event) => updateStepTreatment(event.target.value)}>
            <option value="">Not treatment-specific</option>
            <option value="TEMPERED">Tempered panes</option>
            <option value="HEAT_STRENGTHENED">Heat-strengthened panes</option>
          </select></label>
          <label>Default department<select required value={stepDepartmentId} onChange={(event) => setStepDepartmentId(event.target.value)}>
            <option value="" disabled>Choose a department</option>
            {departments.map((department) => <option value={department.id} key={department.id}>{department.name}</option>)}
          </select></label>
          <label>Delay target (working days)<input required type="number" min={1} max={365} value={stepDelayTargetWorkdays} onChange={(event) => setStepDelayTargetWorkdays(event.target.value)} /></label>
          <label>Position in standard order<select value={stepAfterId} onChange={(event) => setStepAfterId(event.target.value)}>
            <option value="">At beginning</option>
            {steps.filter((step) => !stepPaneHeatTreatment || stepScopes.get(step.id) === "PANE")
              .map((step) => <option value={step.id} key={step.id}>After {step.name}</option>)}
          </select></label>
          <p className="form-hint">This step will be included in the standard workflow for future orders.</p>
          <p className="form-hint">A treatment-specific step only receives matching panes; the standard Heat Treatment step can handle other treatment types.</p>
          <div className="production-step-create-actions">
            <button className="edit-button" type="button" onClick={() => setCreatingStep(false)}>Cancel</button>
            <button className="primary-button" type="submit" disabled={savingStep}>{savingStep ? "Adding step…" : "Add production step"}</button>
          </div>
        </form>}
        {loading ? <div className="loading">Loading production steps…</div> : steps.length === 0 ? (
          <p className="muted">No production steps are configured.</p>
        ) : (
          <ul className="production-step-list">{steps.map((step) => <ProductionStepEditor
            key={step.id}
            step={step}
            departments={departments}
            canSelectPaneHeatTreatment={
              stepScopes.get(step.id) === "PANE"
              && (step.code === "HEAT_TREATMENT" || step.code.startsWith("CUSTOM_"))
            }
            onSaved={updateStep}
          />)}</ul>
        )}
      </section>
    </div>
  );
}
