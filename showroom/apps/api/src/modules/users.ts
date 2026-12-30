import {
  availabilitySchema,
  createUserSchema,
  dealershipRoles,
  platformRoles,
  pageSchema,
  updateUserSchema,
  type Page,
  type Role,
  type User,
} from "@showroom/shared";
import { Router, type Request } from "express";
import { z } from "zod";
import { hashPassword } from "../lib/crypto.ts";
import {
  buildUpdate,
  transaction,
  type Db,
  type Queryable,
} from "../lib/db.ts";
import { ApiError, notFound } from "../lib/errors.ts";
import { actorOf, allow } from "../middleware/auth.ts";

export const userColumns = `id, branch_id AS "branchId", full_name AS "fullName",
  email, role, is_available AS "isAvailable", is_active AS "isActive",
  (SELECT is_platform FROM dealerships
    WHERE dealerships.id = users.dealership_id) AS "isPlatform"`;

export async function findUser(db: Queryable, id: string) {
  const { rows } = await db.query<User>(
    `SELECT ${userColumns} FROM users WHERE id = $1`,
    [id],
  );
  return rows[0];
}

export function userRoutes(db: Db) {
  const router = Router();

  router.patch("/me/availability", allow("sales"), async (req, res) => {
    const { isAvailable } = availabilitySchema.parse(req.body);
    const { rows } = await db.query<User>(
      `UPDATE users SET is_available = $2 WHERE id = $1 RETURNING ${userColumns}`,
      [actorOf(req).id, isAvailable],
    );
    res.json(rows[0]);
  });

  router.use(allow("admin"));

  router.get("/", async (req, res) => {
    const { page, pageSize } = pageSchema.parse(req.query);
    const { dealershipId } = actorOf(req);
    const [list, count] = await Promise.all([
      db.query<User>(
        `SELECT ${userColumns} FROM users
          WHERE dealership_id = $1 AND deleted_at IS NULL
          ORDER BY full_name, id LIMIT $2 OFFSET $3`,
        [dealershipId, pageSize, (page - 1) * pageSize],
      ),
      db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM users
          WHERE dealership_id = $1 AND deleted_at IS NULL`,
        [dealershipId],
      ),
    ]);
    const body: Page<User> = {
      data: list.rows,
      page,
      total: count.rows[0]!.total,
    };
    res.json(body);
  });

  // Each kind of account has its own roles.
  const checkRole = (req: Request, role: Role | undefined) => {
    const actor = actorOf(req);
    const platform = actor.kind === "user" && actor.isPlatform;
    const allowed: readonly Role[] = platform ? platformRoles : dealershipRoles;
    if (role && !allowed.includes(role)) {
      throw new ApiError(400, "validation", "Some fields are invalid", {
        role: "This role is not available",
      });
    }
  };

  router.post("/", async (req, res) => {
    const input = createUserSchema.parse(req.body);
    checkRole(req, input.role);
    const { rows } = await db.query<User>(
      `INSERT INTO users (dealership_id, branch_id, full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${userColumns}`,
      [
        actorOf(req).dealershipId,
        input.branchId,
        input.fullName,
        input.email,
        await hashPassword(input.password),
        input.role,
      ],
    );
    res.status(201).json(rows[0]);
  });

  router.patch("/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const { password, ...input } = updateUserSchema.parse(req.body);
    checkRole(req, input.role);
    const actor = actorOf(req);
    if (
      id === actor.id &&
      (input.isActive === false || (input.role && input.role !== "admin"))
    ) {
      throw new ApiError(
        409,
        "own_account",
        "You cannot deactivate or demote your own account",
      );
    }

    const changes = {
      ...input,
      passwordHash: password && (await hashPassword(password)),
    };
    const { set, values } = buildUpdate(
      changes,
      {
        fullName: "full_name",
        email: "email",
        role: "role",
        branchId: "branch_id",
        isActive: "is_active",
        passwordHash: "password_hash",
      },
      3,
    );
    const user = await transaction(db, async (client) => {
      const { rows } = await client.query<User>(
        `UPDATE users SET ${set}
          WHERE id = $1 AND dealership_id = $2 AND deleted_at IS NULL
         RETURNING ${userColumns}`,
        [id, actor.dealershipId, ...values],
      );
      if (rows[0] && (password || input.isActive === false)) {
        await client.query(
          "UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL",
          [id],
        );
      }
      return rows[0];
    });
    if (!user) throw notFound("User");
    res.json(user);
  });

  router.delete("/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const actor = actorOf(req);
    // Also means an account always keeps at least one admin.
    if (id === actor.id) {
      throw new ApiError(
        409,
        "own_account",
        "You cannot delete your own account",
      );
    }
    await transaction(db, async (client) => {
      // The address is given up, so it can be used for a new account.
      const { rowCount } = await client.query(
        `UPDATE users SET deleted_at = now(), is_active = false,
                          email = id || '@deleted.invalid'
          WHERE id = $1 AND dealership_id = $2 AND deleted_at IS NULL`,
        [id, actor.dealershipId],
      );
      if (!rowCount) throw notFound("User");
      await client.query(
        "UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL",
        [id],
      );
      // Customers still waiting go back to be given to someone else.
      await client.query(
        "UPDATE leads SET assigned_to = NULL WHERE assigned_to = $1 AND status <> 'closed'",
        [id],
      );
    });
    res.status(204).end();
  });

  return router;
}
