import { z } from "zod";
import type { Branch } from "./index.ts";
import { pageSchema } from "./page.ts";

export const carCategories = ["suv", "sedan", "luxury", "ev"] as const;
export type CarCategory = (typeof carCategories)[number];

export const carConditions = ["new", "used"] as const;
export type CarCondition = (typeof carConditions)[number];

export const maxVehiclePhotos = 8;

export const vehicleStatuses = [
  "available",
  "reserved",
  "in_transit",
  "sold",
] as const;
export type VehicleStatus = (typeof vehicleStatuses)[number];

const text = z.string().trim().min(1).max(80);
const optionalText = z.string().trim().min(1).max(120).nullable();
const count = z.number().int().min(0).max(2_000_000);
const optionalCount = z.number().int().min(1).max(2_000_000).nullable();
const price = z.number().positive().max(9_999_999_999);

const trimFields = {
  make: text,
  model: text,
  name: text,
  year: z.number().int().min(1950).max(2100),
  category: z.enum(carCategories),
  engine: optionalText,
  transmission: optionalText,
  horsepower: optionalCount,
  topSpeedKmh: optionalCount,
  warrantyYears: z.number().int().min(0).max(50).nullable(),
  warrantyKm: count.nullable(),
};
export const createTrimSchema = z.object(trimFields);
export const updateTrimSchema = createTrimSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");
export type TrimInput = z.infer<typeof createTrimSchema>;

export const createVehicleSchema = z.object({
  trimId: z.uuid(),
  branchId: z.uuid(),
  // The letters I, O and Q are never used in a VIN.
  vin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-HJ-NPR-Z0-9]{17}$/, "A VIN has 17 letters and digits"),
  exteriorColorId: z.number().int().min(1).max(32_767),
  interiorColorId: z.number().int().min(1).max(32_767),
  mileageKm: count,
  condition: z.enum(carConditions),
  isCertified: z.boolean(),
  cashPrice: price,
  installmentPrice: price.nullable(),
  status: z.enum(vehicleStatuses),
});
export const updateVehicleSchema = createVehicleSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");
export type VehicleInput = z.infer<typeof createVehicleSchema>;

export const vehicleFilterSchema = pageSchema.extend({
  q: z.string().trim().max(80).optional(),
  branchId: z.uuid().optional(),
  category: z.enum(carCategories).optional(),
  condition: z.enum(carConditions).optional(),
  status: z.enum(vehicleStatuses).optional(),
});

export interface Trim extends TrimInput {
  id: string;
}

export interface Color {
  id: number;
  nameAr: string;
  nameEn: string;
  hex: string;
}

export interface Vehicle extends VehicleInput {
  id: string;
  make: string;
  model: string;
  trimName: string;
  year: number;
  category: CarCategory;
  photoIds: string[];
  /** Sent with the car, as its branch may have been deleted since. */
  branchNameAr: string;
  branchNameEn: string;
}

export interface StatusChange {
  id: string;
  fromStatus: VehicleStatus | null;
  toStatus: VehicleStatus;
  changedBy: string | null;
  changedAt: string;
}

/** Cars in stock: everything that is not sold. */
export interface InventorySummary {
  total: number;
  byBranch: (Pick<Branch, "id" | "nameAr" | "nameEn"> & { count: number })[];
  byCategory: Record<CarCategory, number>;
  /** Exterior colours in stock. */
  colors: string[];
  /** Some of the counted cars are made-up samples. */
  hasSamples: boolean;
}

/** Available cars of one trim and condition, as customers see them. */
export interface CatalogueCar extends Omit<Trim, "id"> {
  id: string;
  trimId: string;
  condition: CarCondition;
  priceFrom: number;
  /** The instalment price where there is one, else the cash price. */
  financePriceFrom: number;
  colorIds: number[];
  /** Photos of the available cars in this group. */
  photoIds: string[];
  /** Number of cars at each branch, by branch id. */
  branches: Record<string, number>;
  isSample: boolean;
}
