import {
  createDeviceSchema,
  pageSchema,
  pairDeviceSchema,
  updateDeviceSchema,
  type Device,
  type OwnDevice,
  type Page,
  type PairingCode,
} from "@showroom/shared";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { hashToken, randomPairingCode, randomToken } from "../lib/crypto.ts";
import { buildUpdate, type Db } from "../lib/db.ts";
import { ApiError, notFound } from "../lib/errors.ts";
import { actorOf, allow, deviceTokenPrefix } from "../middleware/auth.ts";

const deviceColumns = `id, branch_id AS "branchId", name, type, orientation,
  is_active AS "isActive", token_hash IS NOT NULL AS "isPaired",
  pairing_code_hash IS NOT NULL AS "hasPairingCode",
  last_seen_at AS "lastSeenAt", content`;

/** Public: a new screen trades its one-time code for a long-lived token. */
export function pairingRoute(db: Db) {
  const router = Router();
  const limit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: () => {
      throw new ApiError(429, "too_many_attempts", "Try again in 15 minutes");
    },
  });

  router.post("/pair", limit, async (req, res) => {
    const { code } = pairDeviceSchema.parse(req.body);
    const deviceToken = deviceTokenPrefix + randomToken();
    const { rows } = await db.query<Device>(
      `UPDATE devices SET token_hash = $2, pairing_code_hash = NULL,
              last_seen_at = now()
        WHERE pairing_code_hash = $1 AND is_active
          AND EXISTS (SELECT 1 FROM dealerships s
                       WHERE s.id = devices.dealership_id AND s.status = 'active')
        RETURNING ${deviceColumns}`,
      [hashToken(code), hashToken(deviceToken)],
    );
    if (!rows[0]) {
      throw new ApiError(
        400,
        "invalid_code",
        "The code is wrong or no longer valid",
      );
    }
    res.json({ deviceToken, device: rows[0] });
  });

  return router;
}

export function deviceRoutes(db: Db) {
  const router = Router();

  router.get("/me", allow("device"), async (req, res) => {
    const { rows } = await db.query<OwnDevice>(
      `SELECT ${deviceColumns},
              (SELECT json_build_object('nameAr', b.name_ar, 'nameEn', b.name_en)
                 FROM branches b WHERE b.id = devices.branch_id) AS branch
         FROM devices WHERE id = $1`,
      [actorOf(req).id],
    );
    res.json(rows[0]);
  });

  router.post("/me/heartbeat", allow("device"), async (req, res) => {
    await db.query("UPDATE devices SET last_seen_at = now() WHERE id = $1", [
      actorOf(req).id,
    ]);
    res.status(204).end();
  });

  router.use(allow("admin"));

  router.get("/", async (req, res) => {
    const { page, pageSize } = pageSchema.parse(req.query);
    const { dealershipId } = actorOf(req);
    const [list, count] = await Promise.all([
      db.query<Device>(
        `SELECT ${deviceColumns} FROM devices WHERE dealership_id = $1
          ORDER BY name, id LIMIT $2 OFFSET $3`,
        [dealershipId, pageSize, (page - 1) * pageSize],
      ),
      db.query<{ total: number }>(
        "SELECT count(*)::int AS total FROM devices WHERE dealership_id = $1",
        [dealershipId],
      ),
    ]);
    const body: Page<Device> = {
      data: list.rows,
      page,
      total: count.rows[0]!.total,
    };
    res.json(body);
  });

  router.post("/", async (req, res) => {
    const input = createDeviceSchema.parse(req.body);
    const pairing: PairingCode = { pairingCode: randomPairingCode() };
    const { rows } = await db.query<Device>(
      `INSERT INTO devices (dealership_id, branch_id, name, type, orientation,
                            pairing_code_hash)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${deviceColumns}`,
      [
        actorOf(req).dealershipId,
        input.branchId,
        input.name,
        input.type,
        input.orientation,
        hashToken(pairing.pairingCode),
      ],
    );
    res.status(201).json({ device: rows[0], ...pairing });
  });

  router.patch("/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const { set, values } = buildUpdate(
      updateDeviceSchema.parse(req.body),
      {
        name: "name",
        type: "type",
        orientation: "orientation",
        branchId: "branch_id",
        isActive: "is_active",
        content: "content",
      },
      3,
    );
    const { rows } = await db.query<Device>(
      `UPDATE devices SET ${set} WHERE id = $1 AND dealership_id = $2
       RETURNING ${deviceColumns}`,
      [id, actorOf(req).dealershipId, ...values],
    );
    if (!rows[0]) throw notFound("Device");
    res.json(rows[0]);
  });

  // The current token keeps working until the new code is actually used.
  router.post("/:id/pairing-code", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const pairing: PairingCode = { pairingCode: randomPairingCode() };
    const { rowCount } = await db.query(
      `UPDATE devices SET pairing_code_hash = $3
        WHERE id = $1 AND dealership_id = $2`,
      [id, actorOf(req).dealershipId, hashToken(pairing.pairingCode)],
    );
    if (!rowCount) throw notFound("Device");
    res.json(pairing);
  });

  // Codes never expire, so this is how an unused one is closed.
  router.post("/:id/cancel-code", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const { rowCount } = await db.query(
      `UPDATE devices SET pairing_code_hash = NULL
        WHERE id = $1 AND dealership_id = $2`,
      [id, actorOf(req).dealershipId],
    );
    if (!rowCount) throw notFound("Device");
    res.status(204).end();
  });

  // Also drops any unused code, so the screen cannot come back with it.
  router.post("/:id/unpair", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const { rowCount } = await db.query(
      `UPDATE devices SET token_hash = NULL, pairing_code_hash = NULL
        WHERE id = $1 AND dealership_id = $2`,
      [id, actorOf(req).dealershipId],
    );
    if (!rowCount) throw notFound("Device");
    res.status(204).end();
  });

  return router;
}
