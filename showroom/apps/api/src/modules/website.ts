import {
  messageFilterSchema,
  sendMessageSchema,
  updateContentSchema,
  updateMessageSchema,
  websiteSettingsSchema,
  type ContentField,
  type Page,
  type WebsiteContent,
  type WebsiteMessage,
  type WebsiteSettings,
} from "@showroom/shared";
import { raw, Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { Db } from "../lib/db.ts";
import { ApiError, notFound } from "../lib/errors.ts";
import { imageType } from "../lib/image.ts";
import type { Notify } from "../lib/mail.ts";
import { platformAdmin, platformTeam } from "../middleware/auth.ts";

const messageColumns = `id, topic, name, email, phone, message, status,
  created_at AS "createdAt"`;

/** What the public website reads and sends, from its own domain. */
export function publicWebsiteRoutes(db: Db, notify: Notify | null) {
  const router = Router();
  const limit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: () => {
      throw new ApiError(429, "too_many_attempts", "Try again in 15 minutes");
    },
  });

  // Nothing here uses cookies, so any origin may call it.
  router.use((_req, res, next) => {
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Cross-Origin-Resource-Policy", "cross-origin");
    next();
  });

  router.get("/", async (_req, res) => {
    const { rows } = await db.query("SELECT content, whatsapp FROM website");
    res.json(rows[0]);
  });

  router.get("/images/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const { rows } = await db.query<{ mime: string; data: Buffer }>(
      "SELECT mime, data FROM website_images WHERE id = $1",
      [id],
    );
    if (!rows[0]) throw notFound("Image");
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.type(rows[0].mime).send(rows[0].data);
  });

  router.options("/messages", (_req, res) => {
    res.set("Access-Control-Allow-Methods", "POST");
    res.set("Access-Control-Allow-Headers", "Content-Type");
    res.status(204).end();
  });

  router.post("/messages", limit, async (req, res) => {
    const input = sendMessageSchema.parse(req.body);
    // Bots get the same answer, so they learn nothing.
    if (!input.company) {
      await db.query(
        `INSERT INTO website_messages (topic, name, email, phone, message)
         VALUES ($1, $2, $3, $4, $5)`,
        [input.topic, input.name, input.email, input.phone, input.message],
      );
      const { rows } = await db.query<{ email: string | null }>(
        "SELECT notify_email AS email FROM website",
      );
      // The message is already saved, so a mail problem is not the visitor's.
      if (notify && rows[0]?.email) {
        notify(rows[0].email, input).catch((error: unknown) =>
          console.error("Message notification failed:", error),
        );
      }
    }
    res.status(201).json({});
  });

  return router;
}

export function websiteRoutes(
  db: Db,
  websiteUrl: string | undefined,
  canSendEmail: boolean,
) {
  const router = Router();
  // Employees answer messages; only admins change the website itself.
  router.use(platformTeam);

  router.get("/messages", async (req, res) => {
    const { page, pageSize, status } = messageFilterSchema.parse(req.query);
    const where = "($1::text IS NULL OR status = $1)";
    const [list, count] = await Promise.all([
      db.query<WebsiteMessage>(
        `SELECT ${messageColumns} FROM website_messages WHERE ${where}
          ORDER BY created_at DESC, id LIMIT $2 OFFSET $3`,
        [status ?? null, pageSize, (page - 1) * pageSize],
      ),
      db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM website_messages WHERE ${where}`,
        [status ?? null],
      ),
    ]);
    const body: Page<WebsiteMessage> = {
      data: list.rows,
      page,
      total: count.rows[0]!.total,
    };
    res.json(body);
  });

  router.patch("/messages/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const { status } = updateMessageSchema.parse(req.body);
    const { rows } = await db.query<WebsiteMessage>(
      `UPDATE website_messages SET status = $2 WHERE id = $1
       RETURNING ${messageColumns}`,
      [id, status],
    );
    if (!rows[0]) throw notFound("Message");
    res.json(rows[0]);
  });

  router.use(["/content", "/images", "/settings"], platformAdmin);

  router.get("/content", async (_req, res) => {
    // The website knows what it can show, so it supplies the list.
    let fields: ContentField[];
    try {
      const answer = await fetch(`${websiteUrl}/content-fields.json`, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!answer.ok) throw new Error(`Website answered ${answer.status}`);
      // Image originals are paths on the website, so give their full address.
      fields = ((await answer.json()) as ContentField[]).map((field) =>
        field.kind === "image"
          ? {
              ...field,
              ar: `${websiteUrl}${field.ar}`,
              en: `${websiteUrl}${field.en}`,
            }
          : field,
      );
    } catch (error) {
      console.error("Could not read the website's fields:", error);
      throw new ApiError(
        502,
        "website_unreachable",
        "The website could not be reached",
      );
    }
    const { rows } = await db.query("SELECT content FROM website");
    const body: WebsiteContent = { fields, edits: rows[0].content };
    res.json(body);
  });

  router.patch("/content", async (req, res) => {
    const changes = updateContentSchema.parse(req.body);
    const { rows } = await db.query(
      `UPDATE website SET content = jsonb_strip_nulls(content || $1::jsonb)
       RETURNING content`,
      [JSON.stringify(changes)],
    );
    res.json(rows[0].content);
  });

  router.post(
    "/images",
    raw({ type: "image/*", limit: "5mb" }),
    async (req, res) => {
      const data: unknown = req.body;
      const mime = Buffer.isBuffer(data) ? imageType(data) : null;
      if (!mime) {
        throw new ApiError(
          400,
          "invalid_image",
          "Use a PNG, JPEG or WebP image",
        );
      }
      const { rows } = await db.query<{ id: string }>(
        "INSERT INTO website_images (mime, data) VALUES ($1, $2) RETURNING id",
        [mime, data],
      );
      res.status(201).json({ url: `/api/v1/website/images/${rows[0]!.id}` });
    },
  );

  const settings = `notify_email AS "notifyEmail", whatsapp`;
  const withMail = (row: object) =>
    ({ ...row, canSendEmail }) as WebsiteSettings;

  router.get("/settings", async (_req, res) => {
    const { rows } = await db.query(`SELECT ${settings} FROM website`);
    res.json(withMail(rows[0]));
  });

  router.patch("/settings", async (req, res) => {
    const input = websiteSettingsSchema.parse(req.body);
    const { rows } = await db.query(
      `UPDATE website SET notify_email = $1, whatsapp = $2 RETURNING ${settings}`,
      [input.notifyEmail, input.whatsapp],
    );
    res.json(withMail(rows[0]));
  });

  return router;
}
