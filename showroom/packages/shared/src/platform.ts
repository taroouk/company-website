import { z } from "zod";
import type { Role } from "./index.ts";

const name = z.string().trim().min(1).max(120);
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(10).max(200);
const phone = z
  .string()
  .trim()
  .regex(/^\+?[\d\s()-]{7,20}$/);

export const dealershipStatuses = ["pending", "active", "suspended"] as const;
export type DealershipStatus = (typeof dealershipStatuses)[number];

/** A new dealership with its first branch and its owner's account. */
export const signupSchema = z.object({
  nameAr: name,
  nameEn: name,
  phone,
  branchNameAr: name,
  branchNameEn: name,
  fullName: name,
  email,
  password,
});
export type SignupInput = z.infer<typeof signupSchema>;

export const platformUpdateSchema = z
  .object({
    nameAr: name,
    nameEn: name,
    phone,
    status: z.enum(["active", "suspended"]),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "At least one field is required");

export const resetPasswordSchema = z.object({ password });

export interface PlatformDealership {
  id: string;
  nameAr: string;
  nameEn: string;
  phone: string | null;
  status: DealershipStatus;
  createdAt: string;
  ownerName: string | null;
  ownerEmail: string | null;
  branches: number;
  users: number;
  cars: number;
  screens: number;
  customers: number;
}

export interface PlatformAccount {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  branchNameAr: string | null;
  branchNameEn: string | null;
  isActive: boolean;
}

export interface PlatformOverview {
  dealerships: Record<DealershipStatus, number>;
  branches: number;
  cars: number;
  screens: number;
  screensOnline: number;
  customers: number;
  customersThisWeek: number;
  newMessages: number;
}

/** What a new dealership still has to fill in. */
export interface SetupProgress {
  branches: number;
  staff: number;
  cars: number;
  screens: number;
  hasOffers: boolean;
  hasLogo: boolean;
}
