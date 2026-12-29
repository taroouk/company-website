import { z } from "zod";

export const importColumns = [
  "make",
  "model",
  "trim",
  "year",
  "category",
  "branch",
  "vin",
  "exteriorColor",
  "interiorColor",
  "mileage",
  "condition",
  "cashPrice",
  "installmentPrice",
  "status",
] as const;
export type ImportColumn = (typeof importColumns)[number];

export const maxImportRows = 500;

/** Cells exactly as typed in the sheet; the API reads and checks them. */
export const importSchema = z.object({
  rows: z
    .array(z.partialRecord(z.enum(importColumns), z.string().max(200)))
    .min(1)
    .max(maxImportRows),
});

export interface ImportProblem {
  /** Line in the sheet, counting the header as line 1. */
  line: number;
  column: ImportColumn;
  reason: "missing" | "invalid" | "unknown" | "duplicate";
}

export interface ImportResult {
  added: number;
  problems: ImportProblem[];
}
