import {
  createLeadSchema,
  leadFilterSchema,
  updateLeadSchema,
  type Lead,
  type LeadReceipt,
  type Page,
  type Salesperson,
} from "@showroom/shared";
import { Router } from "express";
import { z } from "zod";
import { buildUpdate, type Db } from "../lib/db.ts";
import { ApiError, forbidden, notFound } from "../lib/errors.ts";
import { actorOf, allow, staff, type Actor } from "../middleware/auth.ts";

/** Admins see every customer, reception its branch's, sales only their own. */
const visible = `l.dealership_id = $1
  AND ($2::uuid IS NULL OR l.branch_id = $2)
  AND ($3::uuid IS NULL OR l.assigned_to = $3)`;
const visibleTo = (actor: Actor) => {
  const role = actor.kind === "user" ? actor.role : null;
  return [
    actor.dealershipId,
    role === "admin" ? null : actor.branchId,
    role === "sales" ? actor.id : null,
  ];
};

const leadSelect = `SELECT l.id, l.branch_id AS "branchId", l.name, l.phone,
    l.purpose, l.budget, l.timing, l.status, l.created_at AS "createdAt",
    l.assigned_to AS "assignedTo", u.full_name AS salesperson,
    concat_ws(' ', t.make, t.model, t.name, t.year) AS car
  FROM leads l
  LEFT JOIN users u ON u.id = l.assigned_to
  LEFT JOIN trims t ON t.id = l.trim_id`;
const toLead = (row: Lead): Lead => ({ ...row, car: row.car || null });

export function leadRoutes(db: Db) {
  const router = Router();

  // Goes to whoever, of the branch's available sales staff, has waited longest.
  router.post("/", allow("device"), async (req, res) => {
    const input = createLeadSchema.parse(req.body);
    const { dealershipId, branchId } = actorOf(req);
    const { rows } = await db.query<LeadReceipt>(
      `INSERT INTO leads (dealership_id, branch_id, name, phone, purpose,
                          budget, timing, trim_id, assigned_to)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8,
         (SELECT u.id FROM users u
           WHERE u.dealership_id = $1 AND u.branch_id = $2 AND u.role = 'sales'
             AND u.is_active AND u.is_available
           ORDER BY (SELECT max(l.created_at) FROM leads l
                      WHERE l.assigned_to = u.id) NULLS FIRST, u.id
           LIMIT 1))
       RETURNING (SELECT full_name FROM users
                   WHERE users.id = leads.assigned_to) AS salesperson`,
      [
        dealershipId,
        branchId,
        input.name,
        input.phone,
        input.purpose,
        input.budget,
        input.timing,
        input.trimId,
      ],
    );
    res.status(201).json(rows[0]);
  });

  router.get("/", allow(...staff), async (req, res) => {
    const { page, pageSize, status } = leadFilterSchema.parse(req.query);
    const where = `${visible} AND ($4::text IS NULL OR l.status = $4)`;
    const values = [...visibleTo(actorOf(req)), status ?? null];
    const [list, count] = await Promise.all([
      db.query<Lead>(
        `${leadSelect} WHERE ${where}
          ORDER BY l.created_at DESC, l.id LIMIT $5 OFFSET $6`,
        [...values, pageSize, (page - 1) * pageSize],
      ),
      db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM leads l WHERE ${where}`,
        values,
      ),
    ]);
    const body: Page<Lead> = {
      data: list.rows.map(toLead),
      page,
      total: count.rows[0]!.total,
    };
    res.json(body);
  });

  router.get("/salespeople", allow("admin", "reception"), async (req, res) => {
    const [dealershipId, branchId] = visibleTo(actorOf(req));
    const { rows } = await db.query<Salesperson>(
      `SELECT id, full_name AS "fullName", branch_id AS "branchId",
                is_available AS "isAvailable"
           FROM users
          WHERE dealership_id = $1 AND ($2::uuid IS NULL OR branch_id = $2)
            AND role = 'sales' AND is_active
          ORDER BY full_name, id`,
      [dealershipId, branchId],
    );
    res.json(rows);
  });

  router.patch("/:id", allow(...staff), async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const input = updateLeadSchema.parse(req.body);
    const actor = actorOf(req);
    if (input.assignedTo && actor.kind === "user" && actor.role === "sales") {
      throw forbidden();
    }
    const scope = visibleTo(actor);
    const { rows: found } = await db.query<{ canTake: boolean }>(
      `SELECT $5::uuid IS NULL OR EXISTS (
                SELECT 1 FROM users u
                 WHERE u.id = $5 AND u.dealership_id = l.dealership_id
                   AND u.branch_id = l.branch_id AND u.role = 'sales'
                   AND u.is_active) AS "canTake"
         FROM leads l WHERE ${visible} AND l.id = $4`,
      [...scope, id, input.assignedTo ?? null],
    );
    if (!found[0]) throw notFound("Customer");
    if (!found[0].canTake) {
      throw new ApiError(
        400,
        "invalid_reference",
        "Choose an active salesperson from the customer's branch",
      );
    }
    const { set, values } = buildUpdate(
      input,
      { status: "status", assignedTo: "assigned_to" },
      5,
    );
    await db.query(`UPDATE leads l SET ${set} WHERE ${visible} AND l.id = $4`, [
      ...scope,
      id,
      ...values,
    ]);
    const { rows } = await db.query<Lead>(`${leadSelect} WHERE l.id = $1`, [
      id,
    ]);
    res.json(toLead(rows[0]!));
  });

  return router;
}
