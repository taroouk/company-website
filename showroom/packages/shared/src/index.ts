import { z } from "zod";
import { screenOffersSchema, type ScreenOffers } from "./screenOffers.ts";

export const dealershipRoles = ["admin", "reception", "sales"] as const;
/** "support" is a Techno employee; only Techno's own account may have one. */
export const platformRoles = ["admin", "support"] as const;
export const roles = [...dealershipRoles, "support"] as const;
export type Role = (typeof roles)[number];

export const deviceTypes = ["kiosk", "robot", "signage", "tablet"] as const;
export type DeviceType = (typeof deviceTypes)[number];

export const screenSections = [
  "cars",
  "finance",
  "reception",
  "offers",
] as const;
export type ScreenSection = (typeof screenSections)[number];

export const orientations = ["landscape", "portrait"] as const;
export type Orientation = (typeof orientations)[number];

const name = z.string().trim().min(1).max(120);
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(10).max(200);

const notEmpty = (value: object) => Object.keys(value).length > 0;
const notEmptyMessage = "At least one field is required";

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(200),
});

export const createUserSchema = z
  .object({
    fullName: name,
    email,
    password,
    role: z.enum(roles),
    branchId: z.uuid().nullable(),
  })
  .refine((u) => ["admin", "support"].includes(u.role) || u.branchId !== null, {
    path: ["branchId"],
    message: "Reception and sales users need a branch",
  });

export const updateUserSchema = z
  .object({
    fullName: name,
    email,
    password,
    role: z.enum(roles),
    branchId: z.uuid().nullable(),
    isActive: z.boolean(),
  })
  .partial()
  .refine(notEmpty, notEmptyMessage);

export const availabilitySchema = z.object({ isAvailable: z.boolean() });

const phone = z.string().trim().max(20).nullable();

export const createBranchSchema = z.object({
  nameAr: name,
  nameEn: name,
  phone: phone.default(null),
});

export const updateBranchSchema = z
  .object({ nameAr: name, nameEn: name, phone, isActive: z.boolean() })
  .partial()
  .refine(notEmpty, notEmptyMessage);

export const updateDealershipSchema = z
  .object({
    nameAr: name,
    nameEn: name,
    logoUrl: z
      .string()
      .max(500)
      .regex(/^(https:\/\/|\/(?!\/))/, "Must be an https URL or a local path")
      .nullable(),
    theme: z.record(z.string(), z.string().max(100)),
    screenOffers: screenOffersSchema.nullable(),
  })
  .partial()
  .refine(notEmpty, notEmptyMessage);

export const screenContentSchema = z.object({
  sections: z
    .array(z.enum(screenSections))
    .min(1)
    .refine((list) => new Set(list).size === list.length, "Duplicate section"),
  // Empty means the default tagline, and no ticker.
  welcomeAr: z.string().trim().max(120),
  welcomeEn: z.string().trim().max(120),
  tickerAr: z.string().trim().max(500),
  tickerEn: z.string().trim().max(500),
});
export type ScreenContent = z.infer<typeof screenContentSchema>;

export const createDeviceSchema = z.object({
  name,
  type: z.enum(deviceTypes),
  orientation: z.enum(orientations),
  branchId: z.uuid(),
});

export const updateDeviceSchema = z
  .object({
    name,
    type: z.enum(deviceTypes),
    orientation: z.enum(orientations),
    branchId: z.uuid(),
    isActive: z.boolean(),
    content: screenContentSchema,
  })
  .partial()
  .refine(notEmpty, notEmptyMessage);

export const pairDeviceSchema = z.object({
  code: z.string().trim().toUpperCase().length(8),
});

export interface Dealership {
  id: string;
  nameAr: string;
  nameEn: string;
  logoUrl: string | null;
  theme: Record<string, string>;
  /** Null until the admin sets them; screens then show samples. */
  screenOffers: ScreenOffers | null;
}

export interface Branch {
  id: string;
  nameAr: string;
  nameEn: string;
  phone: string | null;
  isActive: boolean;
}

export interface User {
  id: string;
  branchId: string | null;
  fullName: string;
  email: string;
  role: Role;
  isAvailable: boolean;
  isActive: boolean;
  /** Works for Techno itself, and manages the company website. */
  isPlatform: boolean;
}

export interface Device {
  id: string;
  branchId: string;
  name: string;
  type: DeviceType;
  orientation: Orientation;
  isActive: boolean;
  isPaired: boolean;
  /** A pairing code is waiting to be used. */
  hasPairingCode: boolean;
  lastSeenAt: string | null;
  content: ScreenContent;
}

/** What a paired screen knows about itself. */
export interface OwnDevice extends Device {
  branch: Pick<Branch, "nameAr" | "nameEn">;
}

export interface Session {
  accessToken: string;
  user: User;
}

export interface PairingCode {
  pairingCode: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

export * from "./import.ts";
export * from "./inventory.ts";
export * from "./leads.ts";
export * from "./page.ts";
export * from "./platform.ts";
export * from "./screenOffers.ts";
export * from "./website.ts";
