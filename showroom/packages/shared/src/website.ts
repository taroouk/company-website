import { z } from "zod";
import { pageSchema } from "./page.ts";

export const messageStatuses = ["new", "replied"] as const;
export type MessageStatus = (typeof messageStatuses)[number];

const phone = z
  .string()
  .trim()
  .regex(/^\+?[\d\s()-]{7,20}$/);

export const sendMessageSchema = z.object({
  topic: z.string().trim().max(120).default(""),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().pipe(z.email().max(254)),
  phone: phone.nullable().default(null),
  message: z.string().trim().min(1).max(4000),
  /** Hidden from people; only bots fill it in. */
  company: z.string().max(200).default(""),
});
export type SendMessage = z.infer<typeof sendMessageSchema>;

export const messageFilterSchema = pageSchema.extend({
  status: z.enum(messageStatuses).optional(),
});
export const updateMessageSchema = z.object({
  status: z.enum(messageStatuses),
});

/** Path of one text or image, such as "projects.ar.0.title". */
const contentKey = z
  .string()
  .max(120)
  .regex(/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/);

/** Null puts the original back. */
export const updateContentSchema = z.record(
  contentKey,
  z.string().trim().min(1).max(3000).nullable(),
);

export const websiteSettingsSchema = z.object({
  notifyEmail: z.string().trim().pipe(z.email().max(254)).nullable(),
  // International format, digits only, as wa.me links need it.
  whatsapp: z
    .string()
    .regex(/^[1-9]\d{7,14}$/)
    .nullable(),
});

export interface WebsiteMessage {
  id: string;
  topic: string;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  status: MessageStatus;
  createdAt: string;
}

export interface WebsiteSettings {
  notifyEmail: string | null;
  whatsapp: string | null;
  /** False until the server has a mail service to send with. */
  canSendEmail: boolean;
}

/** One editable item, with the website's original in each language. */
export interface ContentField {
  /** Contains "*" where the language goes; images have one key for both. */
  key: string;
  kind: "text" | "image";
  ar: string;
  en: string;
}

export interface WebsiteContent {
  fields: ContentField[];
  edits: Record<string, string>;
}
