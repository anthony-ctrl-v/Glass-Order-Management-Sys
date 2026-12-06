import { z } from "zod";
import { glassUnitSchema } from "./glass-validation.js";
import { productionScanActions } from "./production-scan-rules.js";

const optionalText = z.string().trim().max(250).optional().nullable();

export const addressSchema = z.object({
  line1: optionalText,
  line2: optionalText,
  city: optionalText,
  region: optionalText,
  postalCode: optionalText,
  country: optionalText,
});

export const customerSchema = z.object({
  legalName: z.string().trim().min(1).max(200),
  phone: optionalText,
  email: z.string().trim().email().max(254).optional().nullable().or(z.literal("")),
  billingAddress: addressSchema.optional(),
  shippingAddress: addressSchema.optional(),
  contact: z.object({
    name: z.string().trim().min(1).max(150),
    phone: optionalText,
    email: z.string().trim().email().max(254).optional().nullable().or(z.literal("")),
    role: optionalText,
    notes: z.string().trim().max(2000).optional().nullable(),
  }),
});

const unitPriceSchema = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter a non-negative price with up to two decimal places.");

const orderItemSchema = z.object({
  description: z.string().trim().min(1).max(500),
  quantity: z.number().int().positive().max(100_000),
  unitPrice: unitPriceSchema,
  glassUnit: glassUnitSchema,
});

export const createOrderSchema = z.object({
  customerId: z.string().min(1),
  dueDate: z.string().date().optional().or(z.literal("")),
  status: z.enum(["DRAFT", "OPEN"]).default("OPEN"),
  billingAddress: addressSchema.optional(),
  shippingAddress: addressSchema.optional(),
  shippingContact: z.object({
    name: optionalText,
    phone: optionalText,
    email: z.string().trim().email().max(254).optional().nullable().or(z.literal("")),
  }).optional(),
  items: z.array(orderItemSchema).min(1).max(100),
});

export const updateOrderSchema = z.object({
  dueDate: z.string().date().nullable().optional(),
  status: z.enum(["DRAFT", "OPEN", "CANCELLED"]).optional(),
  billingAddress: addressSchema.optional(),
  shippingAddress: addressSchema.optional(),
  shippingContact: z.object({
    name: optionalText,
    phone: optionalText,
    email: z.string().trim().email().max(254).optional().nullable().or(z.literal("")),
  }).optional(),
});

export const updateOrderItemSchema = z.object({
  quantity: z.number().int().positive().max(100_000),
  unitPrice: unitPriceSchema,
});

export const reorderChecklistSchema = z.object({
  stepIds: z.array(z.string().min(1)).min(1).max(100).refine(
    (stepIds) => new Set(stepIds).size === stepIds.length,
    "Checklist steps must be unique.",
  ),
  reason: z.string().trim().min(1).max(1000),
});

const checklistTaskDetailSchema = z.string().trim().max(500).nullable()
  .transform((value) => value || null);
const optionalChecklistTaskDetailSchema = z.string().trim().max(500).optional()
  .transform((value) => value || null);

export const checklistContentChangeSchema = z.object({
  reason: z.string().trim().min(1).max(1000),
  action: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("UPDATE_TASK_DETAIL"),
      taskId: z.string().min(1).max(128),
      detailSnapshot: checklistTaskDetailSchema,
    }),
    z.object({
      type: z.literal("CHANGE_STEP_DEPARTMENT"),
      stepId: z.string().min(1).max(128),
      departmentId: z.string().min(1).max(128),
    }),
    z.object({
      type: z.literal("ADD_TASK"),
      stepId: z.string().min(1).max(128),
      targetKind: z.enum(["PANE", "UNIT"]),
      targetId: z.string().min(1).max(128),
      detailSnapshot: optionalChecklistTaskDetailSchema,
    }),
    z.object({
      type: z.literal("REMOVE_TASK"),
      taskId: z.string().min(1).max(128),
    }),
  ]),
});

export const scanIdentifierSchema = z.string().trim().min(1).max(120);
export const productionScanSchema = z.object({
  identifier: scanIdentifierSchema,
  taskId: z.string().min(1).max(128),
  action: z.enum(productionScanActions),
});

export const staffRoles = ["ADMINISTRATOR", "SUPERVISOR", "PRODUCTION_STAFF"] as const;
export type StaffRole = typeof staffRoles[number];

export const usernameSchema = z.string()
  .trim()
  .min(3)
  .max(64)
  .regex(/^[A-Za-z0-9._-]+$/, "Use letters, numbers, periods, underscores, or hyphens.")
  .transform((username) => username.toLowerCase());

export const displayNameSchema = z.string().trim().min(1).max(120);
export const passwordSchema = z.string().min(1).max(128);

export const staffLoginSchema = z.object({
  username: usernameSchema,
  password: z.string().min(1).max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
});

export const createStaffSchema = z.object({
  username: usernameSchema,
  displayName: displayNameSchema,
  password: passwordSchema,
  role: z.enum(staffRoles).default("PRODUCTION_STAFF"),
});

export const updateStaffStatusSchema = z.object({
  active: z.boolean(),
});

export const resetStaffPasswordSchema = z.object({
  password: passwordSchema,
});

export const departmentNameSchema = z.string().trim().min(1).max(120);

export const createDepartmentSchema = z.object({
  name: departmentNameSchema,
});

export const updateDepartmentSchema = z.object({
  name: departmentNameSchema.optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide a department name.");

export const updateProductionStepSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  paneHeatTreatment: z.enum(["TEMPERED", "HEAT_STRENGTHENED"]).nullable().optional(),
  defaultDepartmentId: z.string().min(1).optional(),
  delayTargetWorkdays: z.number().int().min(1).max(365).optional(),
}).refine(
  (value) => Object.keys(value).length > 0,
  "Provide a step name, heat-treatment type, department, or delay target.",
);

export const createProductionStepSchema = z.object({
  name: z.string().trim().min(1).max(120),
  paneHeatTreatment: z.enum(["TEMPERED", "HEAT_STRENGTHENED"]).nullable().default(null),
  defaultDepartmentId: z.string().min(1),
  delayTargetWorkdays: z.number().int().min(1).max(365),
  afterStepId: z.string().min(1).nullable(),
});

export const updateStaffDepartmentsSchema = z.object({
  departmentIds: z.array(z.string().min(1)).max(100),
}).refine(
  ({ departmentIds }) => new Set(departmentIds).size === departmentIds.length,
  "Department selections must be unique.",
);
