import {
  dealershipStatuses,
  pageSchema,
  platformUpdateSchema,
  resetPasswordSchema,
  signupSchema,
  type Page,
  type PlatformAccount,
  type PlatformDealership,
  type PlatformOverview,
} from "@showroom/shared";
import { Router } from "express";
import { z } from "zod";
import { createDealership, revokeSessions } from "../lib/accounts.ts";
import { hashPassword } from "../lib/crypto.ts";
import { buildUpdate, transaction, type Db } from "../lib/db.ts";
import { forbidden, notFound } from "../lib/errors.ts";
import { actorOf, platformAdmin, platformTeam } from "../middleware/auth.ts";

const count = (table: string, where = "true") =>
  `(SELECT count(*)::int FROM ${table} x
     WHERE x.dealership_id = d.id AND ${where})`;
const owner = (column: string) =>
  `(SELECT ${column} FROM users u
     WHERE u.dealership_id = d.id AND u.role = 'admin' AND u.deleted_at IS NULL
     ORDER BY u.created_at, u.id LIMIT 1)`;

const dealershipSelect = `SELECT d.id, d.name_ar AS "nameAr",
    d.name_en AS "nameEn", d.contact_phone AS phone, d.status,
    d.created_at AS "createdAt",
    ${owner("full_name")} AS "ownerName", ${owner("email")} AS "ownerEmail",
    ${count("branches", "x.deleted_at IS NULL")} AS branches, ${count("users", "x.deleted_at IS NULL")} AS users,
    ${count("vehicles", "x.status <> 'sold'")} AS cars,
    ${count("devices", "x.is_active AND x.token_hash IS NOT NULL")} AS screens, ${count("leads")} AS customers
  FROM dealerships d`;

const listSchema = pageSchema.extend({
  status: z.enum(dealershipStatuses).optional(),
  q: z.string().trim().max(120).optional(),
});

/** Techno's view of every dealership. Customer details are never included. */
export function platformRoutes(db: Db) {
  const router = Router();
  router.use(platformTeam);

  const find = async (id: string) => {
    const { rows } = await db.query<PlatformDealership>(
      `${dealershipSelect} WHERE d.id = $1 AND NOT d.is_platform`,
      [id],
    );
    if (!rows[0]) throw notFound("Dealership");
    return rows[0];
  };

  router.get("/overview", async (_req, res) => {
    const { rows } = await db.query<PlatformOverview>(
      `SELECT json_build_object(
          'pending', count(*) FILTER (WHERE status = 'pending'),
          'active', count(*) FILTER (WHERE status = 'active'),
          'suspended', count(*) FILTER (WHERE status = 'suspended'))
            AS dealerships,
        (SELECT count(*)::int FROM branches b JOIN dealerships p
            ON p.id = b.dealership_id AND NOT p.is_platform
          WHERE b.deleted_at IS NULL) AS branches,
        (SELECT count(*)::int FROM vehicles WHERE status <> 'sold') AS cars,
        -- A screen counts once it is linked, not while waiting for its code.
        (SELECT count(*)::int FROM devices
          WHERE is_active AND token_hash IS NOT NULL) AS screens,
        (SELECT count(*)::int FROM devices
          WHERE last_seen_at > now() - interval '1 minute'
            AND is_active AND token_hash IS NOT NULL) AS "screensOnline",
        (SELECT count(*)::int FROM leads) AS customers,
        (SELECT count(*)::int FROM leads
          WHERE created_at > now() - interval '7 days') AS "customersThisWeek",
        (SELECT count(*)::int FROM website_messages WHERE status = 'new')
          AS "newMessages"
       FROM dealerships WHERE NOT is_platform`,
    );
    res.json(rows[0]);
  });

  router.get("/dealerships", async (req, res) => {
    const { page, pageSize, status, q } = listSchema.parse(req.query);
    const where = `NOT d.is_platform AND ($1::text IS NULL OR d.status = $1)
      AND ($2::text IS NULL OR position(lower($2) IN lower(concat_ws(' ',
            d.name_ar, d.name_en, d.contact_phone, ${owner("email")}))) > 0)`;
    const values = [status ?? null, q || null];
    const [list, total] = await Promise.all([
      db.query<PlatformDealership>(
        `${dealershipSelect} WHERE ${where}
          ORDER BY (d.status = 'pending') DESC, d.created_at DESC, d.id
          LIMIT $3 OFFSET $4`,
        [...values, pageSize, (page - 1) * pageSize],
      ),
      db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM dealerships d WHERE ${where}`,
        values,
      ),
    ]);
    const body: Page<PlatformDealership> = {
      data: list.rows,
      page,
      total: total.rows[0]!.total,
    };
    res.json(body);
  });

  // Created by Techno itself, so there is nothing to approve.
  router.post("/dealerships", async (req, res) => {
    const id = await createDealership(
      db,
      signupSchema.parse(req.body),
      "active",
    );
    res.status(201).json(await find(id));
  });

  router.patch("/dealerships/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const input = platformUpdateSchema.parse(req.body);
    const current = await find(id);
    const actor = actorOf(req);
    // An employee may approve a new showroom, but not stop or restart one.
    const approving = current.status === "pending" && input.status === "active";
    if (
      input.status &&
      !approving &&
      !(actor.kind === "user" && actor.role === "admin")
    ) {
      throw forbidden();
    }
    const { set, values } = buildUpdate(
      input,
      {
        nameAr: "name_ar",
        nameEn: "name_en",
        phone: "contact_phone",
        status: "status",
      },
      2,
    );
    await transaction(db, async (client) => {
      await client.query(`UPDATE dealerships SET ${set} WHERE id = $1`, [
        id,
        ...values,
      ]);
      if (input.status === "suspended") {
        await client.query(revokeSessions, [id]);
      }
    });
    res.json(await find(id));
  });

  router.get("/dealerships/:id/users", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    await find(id);
    const { rows } = await db.query<PlatformAccount>(
      `SELECT u.id, u.full_name AS "fullName", u.email, u.role,
              u.is_active AS "isActive", b.name_ar AS "branchNameAr",
              b.name_en AS "branchNameEn"
         FROM users u LEFT JOIN branches b ON b.id = u.branch_id
        WHERE u.dealership_id = $1 AND u.deleted_at IS NULL
        ORDER BY u.created_at, u.id`,
      [id],
    );
    res.json(rows);
  });

  // For an owner who is locked out: there is no email reset yet.
  router.post(
    "/dealerships/:id/users/:userId/password",
    platformAdmin,
    async (req, res) => {
      const id = z.uuid().parse(req.params.id);
      const userId = z.uuid().parse(req.params.userId);
      const { password } = resetPasswordSchema.parse(req.body);
      await find(id);
      const passwordHash = await hashPassword(password);
      await transaction(db, async (client) => {
        const { rowCount } = await client.query(
          `UPDATE users SET password_hash = $3
          WHERE id = $1 AND dealership_id = $2 AND deleted_at IS NULL`,
          [userId, id, passwordHash],
        );
        if (!rowCount) throw notFound("User");
        await client.query(
          `UPDATE refresh_tokens SET revoked_at = now()
          WHERE revoked_at IS NULL AND user_id = $1`,
          [userId],
        );
      });
      res.status(204).end();
    },
  );

  return router;
}
