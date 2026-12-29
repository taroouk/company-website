import { z } from "zod";
import { pageSchema } from "./page.ts";

export const leadPurposes = ["buy", "finance"] as const;
export const leadBudgets = ["under_1m", "1m_2m", "over_2m"] as const;
export const leadTimings = ["this_week", "comparing"] as const;
export const leadStatuses = ["new", "contacted", "closed"] as const;
export type LeadStatus = (typeof leadStatuses)[number];

export const createLeadSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d\s()-]{7,20}$/),
  purpose: z.enum(leadPurposes),
  budget: z.enum(leadBudgets),
  timing: z.enum(leadTimings),
  trimId: z.uuid().nullable(),
});
export type LeadInput = z.infer<typeof createLeadSchema>;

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
  car: string | null;
  assignedTo: string | null;
  salesperson: string | null;
  status: LeadStatus;
  createdAt: string;
}

export interface Salesperson {
  id: string;
  fullName: string;
  branchId: string;
  isAvailable: boolean;
}
