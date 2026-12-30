import { z } from "zod";
import { carCategories } from "./inventory.ts";
import { pageSchema } from "./page.ts";

export const leadPurposes = ["buy", "finance"] as const;
export const leadBudgets = ["under_1m", "1m_2m", "over_2m"] as const;
export const leadTimings = ["this_week", "comparing"] as const;
export const leadStatuses = ["new", "contacted", "closed"] as const;
export type LeadStatus = (typeof leadStatuses)[number];

const leadFields = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s()-]{7,20}$/),
  purpose: z.enum(leadPurposes),
  budget: z.enum(leadBudgets),
  timing: z.enum(leadTimings),
  trimId: z.uuid().nullable(),
  /** The kind of car wanted, needed when no car was picked. */
  category: z.enum(carCategories).nullable().default(null),
  /** What the customer can pay up front, in pounds. */
  downPayment: z
    .number()
    .int()
    .min(0)
    .max(2_000_000_000)
    .nullable()
    .default(null),
});

const wantsSomething = (v: { trimId: string | null; category: unknown }) =>
  v.trimId !== null || v.category !== null;
const missingType = {
  path: ["category"],
  message: "Choose a car or a type of car",
};

export const createLeadSchema = leadFields.refine(wantsSomething, missingType);
/** Added by reception or an admin, who may also say where and to whom. */
export const staffLeadSchema = leadFields
  .extend({ branchId: z.uuid().optional(), assignedTo: z.uuid().optional() })
  .refine(wantsSomething, missingType);
export type LeadInput = z.infer<typeof leadFields>;

/** What the screen tells the customer. */
export interface LeadReceipt {
  salesperson: string | null;
}

export const leadFilterSchema = pageSchema.extend({
  status: z.enum(leadStatuses).optional(),
});

export const updateLeadSchema = z
  .object({ status: z.enum(leadStatuses), assignedTo: z.uuid() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");

export interface Lead extends Omit<LeadInput, "trimId"> {
  id: string;
  branchId: string;
  /** Sent with the customer, as the branch may have been deleted since. */
  branchNameAr: string;
  branchNameEn: string;
  car: string | null;
  assignedTo: string | null;
  salesperson: string | null;
  status: LeadStatus;
  /** When the salesperson took the customer on; null while they wait. */
  acceptedAt: string | null;
  createdAt: string;
}

export interface Salesperson {
  id: string;
  fullName: string;
  branchId: string;
  isAvailable: boolean;
}
