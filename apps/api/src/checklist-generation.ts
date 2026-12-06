import { ConflictError } from "./errors.js";

type ChecklistStepType = {
  id: string;
  code: string;
  name: string;
  paneHeatTreatment: "TEMPERED" | "HEAT_STRENGTHENED" | null;
  sortOrder: number;
  delayTargetWorkdays: number;
  defaultDepartment: { id: string; name: string };
};

type ChecklistTreatment = {
  treatment: {
    name: string;
    facilityWorkRequired: boolean;
    isPainting: boolean;
  };
};

type ChecklistPaneSpecification = {
  id: string;
  position: number;
  heatTreatment: string;
  hasHoles: boolean;
  flatPolish: boolean;
  bevel: boolean;
  surfaces: Array<{
    side: string;
    treatments: ChecklistTreatment[];
  }>;
};

type ChecklistGlassUnit = {
  panes: ChecklistPaneSpecification[];
  interlayers: Array<{ gapNumber: number }>;
  cavities: Array<{ gapNumber: number }>;
};

type ChecklistOrderItem = {
  id: string;
  glassUnit: ChecklistGlassUnit | null;
};

type ChecklistPhysicalUnit = {
  id: string;
  orderItemId: string;
  panes: Array<{
    id: string;
    paneSpecificationId: string;
    panePosition: number;
  }>;
};

export type OrderChecklistStepSeed = {
  productionStepTypeId: string;
  stepCodeSnapshot: string;
  nameSnapshot: string;
  scopeSnapshot: "PANE" | "UNIT";
  departmentId: string;
  departmentNameSnapshot: string;
  delayTargetWorkdays: number;
  sortOrder: number;
};

export type ProductionChecklistTaskSeed = {
  productionStepTypeId: string;
  physicalPaneId: string | null;
  physicalUnitId: string | null;
  detailSnapshot: string | null;
};

export type GeneratedChecklist = {
  steps: OrderChecklistStepSeed[];
  tasks: ProductionChecklistTaskSeed[];
};

type TaskTarget =
  | { physicalPaneId: string; physicalUnitId: null }
  | { physicalPaneId: null; physicalUnitId: string };

function stepScope(step: Pick<ChecklistStepType, "code">, inheritedScope: "PANE" | "UNIT") {
  if (step.code === "LAMINATION" || step.code === "INSULATION") return "UNIT";
  if (step.code.startsWith("CUSTOM_")) return inheritedScope;
  return "PANE";
}

export function getChecklistStepScopes(
  steps: Array<Pick<ChecklistStepType, "id" | "code" | "sortOrder">>,
) {
  const scopes = new Map<string, "PANE" | "UNIT">();
  let inheritedScope: "PANE" | "UNIT" = "PANE";
  for (const step of [...steps].sort((left, right) => left.sortOrder - right.sortOrder)) {
    const scope = stepScope(step, inheritedScope);
    scopes.set(step.id, scope);
    inheritedScope = scope;
  }
  return scopes;
}

function gapDetails(gaps: number[]) {
  const distinctGaps = [...new Set(gaps)].sort((left, right) => left - right);
  return distinctGaps.length > 0 ? distinctGaps.map((gap) => `Gap ${gap}`).join(", ") : null;
}

export function buildChecklistForOrder(
  configuredSteps: ChecklistStepType[],
  orderItems: ChecklistOrderItem[],
  physicalUnits: ChecklistPhysicalUnit[],
): GeneratedChecklist {
  const steps = [...configuredSteps].sort((left, right) => left.sortOrder - right.sortOrder);
  const stepsByCode = new Map(steps.map((step) => [step.code, step]));
  if (!stepsByCode.has("CUTTING")) {
    throw new ConflictError('The required production step "CUTTING" is not configured.');
  }
  const itemById = new Map(orderItems.map((item) => [item.id, item]));
  const scopeByStepId = getChecklistStepScopes(steps);
  for (const step of steps) {
    if (
      step.paneHeatTreatment
      && (
        scopeByStepId.get(step.id) !== "PANE"
        || (step.code !== "HEAT_TREATMENT" && !step.code.startsWith("CUSTOM_"))
      )
    ) {
      throw new ConflictError("Heat-treatment-specific settings require a pane-level Heat Treatment or custom step.");
    }
  }

  const tasksByStepId = new Map<string, ProductionChecklistTaskSeed[]>();
  const addTask = (code: string, target: TaskTarget, detailSnapshot: string | null = null) => {
    const step = stepsByCode.get(code);
    if (!step) throw new ConflictError(`The required production step "${code}" is not configured.`);
    const tasksForStep = tasksByStepId.get(step.id) ?? [];
    tasksForStep.push({
      productionStepTypeId: step.id,
      ...target,
      detailSnapshot,
    });
    tasksByStepId.set(step.id, tasksForStep);
  };

  for (const physicalUnit of physicalUnits) {
    const item = itemById.get(physicalUnit.orderItemId);
    const specification = item?.glassUnit;
    if (!specification) {
      throw new ConflictError("A released physical unit does not have a glass specification.");
    }

    for (const step of steps) {
      if (scopeByStepId.get(step.id) !== "UNIT") continue;
      if (step.code.startsWith("CUSTOM_")) {
        if (step.paneHeatTreatment) continue;
        addTask(step.code, { physicalPaneId: null, physicalUnitId: physicalUnit.id });
      } else if (step.code === "LAMINATION" && specification.interlayers.length > 0) {
        addTask(step.code, { physicalPaneId: null, physicalUnitId: physicalUnit.id }, gapDetails(
          specification.interlayers.map((layer) => layer.gapNumber),
        ));
      } else if (step.code === "INSULATION" && specification.cavities.length > 0) {
        addTask(step.code, { physicalPaneId: null, physicalUnitId: physicalUnit.id }, gapDetails(
          specification.cavities.map((cavity) => cavity.gapNumber),
        ));
      }
    }

    for (const physicalPane of physicalUnit.panes) {
      const pane = specification.panes.find(({ id }) => id === physicalPane.paneSpecificationId);
      if (!pane) throw new Error("A physical pane does not match an order pane specification.");

      for (const step of steps) {
        if (scopeByStepId.get(step.id) !== "PANE") continue;
        const target = { physicalPaneId: physicalPane.id, physicalUnitId: null } as const;
        if (step.code.startsWith("CUSTOM_")) {
          if (step.paneHeatTreatment && step.paneHeatTreatment !== pane.heatTreatment) continue;
          addTask(step.code, target);
        } else if (step.code === "CUTTING") {
          addTask(step.code, target);
        } else if (step.code === "HEAT_TREATMENT" && pane.heatTreatment !== "NONE") {
          const treatmentHasSpecificStep = steps.some(
            ({ paneHeatTreatment }) => paneHeatTreatment === pane.heatTreatment,
          );
          if (
            step.paneHeatTreatment === pane.heatTreatment
            || (!step.paneHeatTreatment && !treatmentHasSpecificStep)
          ) {
            addTask(step.code, target, pane.heatTreatment.replaceAll("_", " ").toLowerCase());
          }
        } else if (step.code === "DRILLING" && pane.hasHoles) {
          addTask(step.code, target);
        } else if (step.code === "SURFACE_TREATMENT") {
          for (const surface of pane.surfaces) {
            for (const { treatment } of surface.treatments) {
              if (!treatment.facilityWorkRequired || treatment.isPainting) continue;
              addTask(step.code, target, `${treatment.name} — Side ${surface.side}`);
            }
          }
        } else if (step.code === "EDGE_WORK") {
          if (pane.flatPolish) addTask(step.code, target, "Flat polish");
          if (pane.bevel) addTask(step.code, target, "Bevel");
        } else if (step.code === "PAINTING") {
          for (const surface of pane.surfaces) {
            for (const { treatment } of surface.treatments) {
              if (treatment.isPainting) {
                addTask(step.code, target, `${treatment.name} — Side ${surface.side}`);
              }
            }
          }
        }
      }
    }
  }

  const usedSteps = steps.filter((step) => tasksByStepId.has(step.id));
  return {
    steps: usedSteps.map((step, index) => ({
      productionStepTypeId: step.id,
      stepCodeSnapshot: step.code,
      nameSnapshot: step.name,
      scopeSnapshot: scopeByStepId.get(step.id) ?? "PANE",
      departmentId: step.defaultDepartment.id,
      departmentNameSnapshot: step.defaultDepartment.name,
      delayTargetWorkdays: step.delayTargetWorkdays,
      sortOrder: index + 1,
    })),
    tasks: usedSteps.flatMap((step) => tasksByStepId.get(step.id) ?? []),
  };
}
