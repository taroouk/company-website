import { randomUUID } from "node:crypto";
import {
  createBranchSchema,
  updateBranchSchema,
  updateDealershipSchema,
  type Branch,
  type Dealership,
  type SetupProgress,
} from "@showroom/shared";
import { raw, Router } from "express";
import { z } from "zod";
import { buildUpdate, transaction, type Db } from "../lib/db.ts";
import { ApiError, notFound } from "../lib/errors.ts";
import { imageType, maxImageBytes } from "../lib/image.ts";
import { actorOf, allow, staff } from "../middleware/auth.ts";

const dealershipColumns = `id, name_ar AS "nameAr", name_en AS "nameEn",
  logo_url AS "logoUrl", theme, screen_offers AS "screenOffers"`;
const branchColumns = `id, name_ar AS "nameAr", name_en AS "nameEn", phone,
  is_active AS "isActive"`;

export function dealershipRoutes(db: Db) {
  const router = Router();

  router.get("/", allow(...staff, "support", "device"), async (req, res) => {
    const { rows } = await db.query<Dealership>(
      `SELECT ${dealershipColumns} FROM dealerships WHERE id = $1`,
      [actorOf(req).dealershipId],
    );
    res.json(rows[0]);
  });

  router.patch("/", allow("admin"), async (req, res) => {
    const { set, values } = buildUpdate(
      updateDealershipSchema.parse(req.body),
      {
        nameAr: "name_ar",
        nameEn: "name_en",
        logoUrl: "logo_url",
        theme: "theme",
        screenOffers: "screen_offers",
      },
      2,
    );
    const { rows } = await db.query<Dealership>(
      `UPDATE dealerships SET ${set} WHERE id = $1 RETURNING ${dealershipColumns}`,
      [actorOf(req).dealershipId, ...values],
    );
    res.json(rows[0]);
  });

  router.get("/setup", allow("admin"), async (req, res) => {
    const { rows } = await db.query<SetupProgress>(
      `SELECT
         (SELECT count(*)::int FROM branches WHERE dealership_id = d.id) AS branches,
         (SELECT count(*)::int FROM users
           WHERE dealership_id = d.id AND role <> 'admin') AS staff,
         (SELECT count(*)::int FROM vehicles WHERE dealership_id = d.id) AS cars,
         (SELECT count(*)::int FROM devices WHERE dealership_id = d.id) AS screens,
         d.screen_offers IS NOT NULL AS "hasOffers",
         d.logo_url IS NOT NULL AS "hasLogo"
       FROM dealerships d WHERE d.id = $1`,
      [actorOf(req).dealershipId],
    );
    res.json(rows[0]);
  });

  router.post(
    "/logo",
    allow("admin"),
    raw({ type: "image/*", limit: maxImageBytes }),
    async (req, res) => {
      const data: unknown = req.body;
      const mime = Buffer.isBuffer(data) ? imageType(data) : null;
      if (!mime) {
        throw new ApiError(400, "invalid_image", "Use a PNG, JPEG or WebP");
      }
      const id = randomUUID();
      const dealership = await transaction(db, async (client) => {
        await client.query(
          `INSERT INTO dealership_logos (id, dealership_id, mime, data)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (dealership_id)
           DO UPDATE SET id = $1, mime = $3, data = $4`,
          [id, actorOf(req).dealershipId, mime, data],
        );
        const { rows } = await client.query<Dealership>(
          `UPDATE dealerships SET logo_url = $2 WHERE id = $1
           RETURNING ${dealershipColumns}`,
          [actorOf(req).dealershipId, `/api/v1/logos/${id}`],
        );
        return rows[0];
      });
      res.json(dealership);
    },
  );

  return router;
}

/** Public: screens and pages show logos with a plain <img>. */
export function logoRoutes(db: Db) {
  const router = Router();
  router.get("/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const { rows } = await db.query<{ mime: string; data: Buffer }>(
      "SELECT mime, data FROM dealership_logos WHERE id = $1",
      [id],
    );
    if (!rows[0]) throw notFound("Image");
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.type(rows[0].mime).send(rows[0].data);
  });
  return router;
}

export function branchRoutes(db: Db) {
  const router = Router();

  // Only admins see closed branches, so they can reopen them.
  router.get("/", allow(...staff, "device"), async (req, res) => {
    const actor = actorOf(req);
    const isAdmin = actor.kind === "user" && actor.role === "admin";
    const { rows } = await db.query<Branch>(
      `SELECT ${branchColumns} FROM branches
        WHERE dealership_id = $1 AND (is_active OR $2)
        ORDER BY created_at, id`,
      [actor.dealershipId, isAdmin],
    );
    res.json(rows);
  });

  router.post("/", allow("admin"), async (req, res) => {
    const input = createBranchSchema.parse(req.body);
    const { rows } = await db.query<Branch>(
      `INSERT INTO branches (dealership_id, name_ar, name_en, phone)
       VALUES ($1, $2, $3, $4) RETURNING ${branchColumns}`,
      [actorOf(req).dealershipId, input.nameAr, input.nameEn, input.phone],
    );
    res.status(201).json(rows[0]);
  });

  router.patch("/:id", allow("admin"), async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const { set, values } = buildUpdate(
      updateBranchSchema.parse(req.body),
      {
        nameAr: "name_ar",
        nameEn: "name_en",
        phone: "phone",
        isActive: "is_active",
      },
      3,
    );
    const { rows } = await db.query<Branch>(
      `UPDATE branches SET ${set} WHERE id = $1 AND dealership_id = $2
       RETURNING ${branchColumns}`,
      [id, actorOf(req).dealershipId, ...values],
    );
    if (!rows[0]) throw notFound("Branch");
    res.json(rows[0]);
  });

  return router;
}
