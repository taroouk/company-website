import {
  createLeadSchema,
  leadFilterSchema,
  staffLeadSchema,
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

/**
 * Admins see every customer and reception its branch's. Sales see their own,
 * and those of their branch whom nobody has yet.
 */
const visible = `l.dealership_id = $1
  AND ($2::uuid IS NULL OR l.branch_id = $2)
  AND ($3::uuid IS NULL OR l.assigned_to = $3
       OR (l.assigned_to IS NULL AND l.status <> 'closed' AND l.branch_id = $2))`;
const visibleTo = (actor: Actor) => {
  const role = actor.kind === "user" ? actor.role : null;
  return [
    actor.dealershipId,
    role === "admin" ? null : actor.branchId,
    role === "sales" ? actor.id : null,
  ];
};

const leadSelect = `SELECT l.id, l.branch_id AS "branchId", l.name, l.phone,
    l.purpose, l.budget, l.timing, l.category,
    (SELECT name_ar FROM branches WHERE branches.id = l.branch_id) AS "branchNameAr",
    (SELECT name_en FROM branches WHERE branches.id = l.branch_id) AS "branchNameEn",
    l.down_payment AS "downPayment", l.accepted_at AS "acceptedAt", l.status, l.created_at AS "createdAt",
    l.assigned_to AS "assignedTo", u.full_name AS salesperson,
    concat_ws(' ', t.make, t.model, t.name, t.year) AS car
  FROM leads l
  LEFT JOIN users u ON u.id = l.assigned_to
  LEFT JOIN trims t ON t.id = l.trim_id`;
// The number is for whoever takes the customer, not everyone who could.
const toLead = (row: Lead, actor: Actor): Lead => ({
  ...row,
  car: row.car || null,
  phone:
    actor.kind === "user" && actor.role === "sales" && !row.assignedTo
      ? ""
      : row.phone,
});

const actorOfId = (actor: Actor) => (actor.kind === "user" ? actor.id : null);

export function leadRoutes(db: Db) {
  const router = Router();

  // Goes to whoever, of the branch's available sales staff, has waited longest.
  router.post("/", allow("device", "admin", "reception"), async (req, res) => {
    const actor = actorOf(req);
    const byStaff = actor.kind === "user";
    const input: z.infer<typeof staffLeadSchema> = byStaff
      ? staffLeadSchema.parse(req.body)
      : createLeadSchema.parse(req.body);
    const { dealershipId } = actor;
    // Only an admin works across branches.
    const branchId =
      actor.kind === "user" && actor.role === "admin"
        ? input.branchId
        : actor.branchId;
    if (byStaff) {
      const { rows: ok } = await db.query(
        `SELECT 1 FROM branches b
          WHERE b.id = $2 AND b.dealership_id = $1 AND b.is_active
            AND ($3::uuid IS NULL OR EXISTS (
                  SELECT 1 FROM users u
                   WHERE u.id = $3 AND u.dealership_id = $1 AND u.branch_id = b.id
                     AND u.role = 'sales' AND u.is_active))`,
        [dealershipId, branchId ?? null, input.assignedTo ?? null],
      );
      if (!ok[0]) {
        throw new ApiError(
          400,
          "invalid_reference",
          "Choose an open branch and one of its salespeople",
        );
      }
    }
    const { rows } = await db.query<LeadReceipt>(
      `INSERT INTO leads (dealership_id, branch_id, name, phone, purpose,
                          budget, timing, trim_id, category, down_payment,
                          created_by, assigned_to)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
         coalesce($12::uuid, (SELECT u.id FROM users u
           WHERE u.dealership_id = $1 AND u.branch_id = $2 AND u.role = 'sales'
             AND u.is_active AND u.is_available
           ORDER BY (SELECT max(l.created_at) FROM leads l
                      WHERE l.assigned_to = u.id) NULLS FIRST, u.id
           LIMIT 1)))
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
        // A picked car already says what kind it is.
        input.trimId ? null : input.category,
        input.downPayment,
        actor.kind === "user" ? actor.id : null,
        input.assignedTo ?? null,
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
      data: list.rows.map((row) => toLead(row, actorOf(req))),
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

  // A salesperson takes a customer on; the manager or reception may record
  // that the one it was given to has.
  router.post("/:id/claim", allow(...staff), async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const actor = actorOf(req);
    const sales = actor.kind === "user" && actor.role === "sales";
    const scope = visibleTo(actor);
    // One statement, so of two people pressing at once only one gets it.
    const { rowCount } = await db.query(
      `UPDATE leads l
          SET assigned_to = coalesce($5::uuid, l.assigned_to), accepted_at = now()
        WHERE ${visible} AND l.id = $4 AND l.status <> 'closed'
          AND l.accepted_at IS NULL
          AND coalesce($5::uuid, l.assigned_to) IS NOT NULL`,
      [...scope, id, sales ? actorOfId(actor) : null],
    );
    // A salesperson who lost the race no longer sees it, but is told why.
    const { rows } = await db.query<Lead>(
      `${leadSelect} WHERE l.id = $1 AND l.dealership_id = $2
         AND ($3::uuid IS NULL OR l.branch_id = $3)`,
      [id, actor.dealershipId, scope[1]],
    );
    const lead = rows[0];
    if (!lead) throw notFound("Customer");
    const done =
      lead.acceptedAt && (!sales || lead.assignedTo === actorOfId(actor));
    if (!rowCount && !done) {
      throw !sales && !lead.assignedTo
        ? new ApiError(409, "not_assigned", "Choose a salesperson first")
        : new ApiError(
            409,
            "already_claimed",
            "Someone else has this customer",
          );
    }
    res.json(toLead(lead, actor));
  });

  router.patch("/:id", allow(...staff), async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const input = updateLeadSchema.parse(req.body);
    const actor = actorOf(req);
    if (input.assignedTo && actor.kind === "user" && actor.role === "sales") {
      throw forbidden();
    }
    const scope = visibleTo(actor);
    const { rows: found } = await db.query<{
      canTake: boolean;
      assignedTo: string | null;
    }>(
      `SELECT l.assigned_to AS "assignedTo", $5::uuid IS NULL OR EXISTS (
                SELECT 1 FROM users u
                 WHERE u.id = $5 AND u.dealership_id = l.dealership_id
                   AND u.branch_id = l.branch_id AND u.role = 'sales'
                   AND u.is_active) AS "canTake"
         FROM leads l WHERE ${visible} AND l.id = $4`,
      [...scope, id, input.assignedTo ?? null],
    );
    if (!found[0]) throw notFound("Customer");
    // A waiting customer has to be taken before anything else is done.
    const sales = actor.kind === "user" && actor.role === "sales";
    if (sales && !found[0].assignedTo) throw forbidden();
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
    // Saying they were contacted says you have them.
    const accepts =
      sales && input.status && input.status !== "new"
        ? ", accepted_at = coalesce(accepted_at, now())"
        : "";
    await db.query(
      `UPDATE leads l SET ${set}${accepts} WHERE ${visible} AND l.id = $4`,
      [...scope, id, ...values],
    );
    const { rows } = await db.query<Lead>(`${leadSelect} WHERE l.id = $1`, [
      id,
    ]);
    res.json(toLead(rows[0]!, actor));
  });

  return router;
}
