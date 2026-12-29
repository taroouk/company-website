import { randomUUID } from "node:crypto";
import type { Role } from "@showroom/shared";
import request from "supertest";
import { afterAll, inject } from "vitest";
import { createApp } from "../src/app.ts";
import { hashPassword } from "../src/lib/crypto.ts";
import { createPool } from "../src/lib/db.ts";
import { signAccessToken } from "../src/middleware/auth.ts";

export const secret = "test-secret-test-secret-test-secret";
export const password = "correct-horse-battery";
export const db = createPool(inject("databaseUrl"));
afterAll(() => db.end());

/** Each app has its own rate-limit counters. */
export const newApp = () =>
  createApp(db, {
    NODE_ENV: "test",
    DATABASE_URL: "",
    JWT_SECRET: secret,
    PORT: 0,
    TRUST_PROXY: 0,
    HOST: "127.0.0.1",
  });

const passwordHash = hashPassword(password);

/** A dealership with one branch and one user per role. */
export async function createDealership() {
  const suffix = randomUUID();
  const dealer = await db.query(
    "INSERT INTO dealerships (name_ar, name_en) VALUES ('معرض', 'Dealer') RETURNING id",
  );
  const id: string = dealer.rows[0].id;
  const branch = await db.query(
    "INSERT INTO branches (dealership_id, name_ar, name_en) VALUES ($1, 'فرع', 'Branch') RETURNING id",
    [id],
  );
  const branchId: string = branch.rows[0].id;
  const addUser = async (role: Role) => {
    const email = `${role}-${suffix}@example.test`;
    const { rows } = await db.query(
      `INSERT INTO users (dealership_id, branch_id, full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [id, branchId, role, email, await passwordHash, role],
    );
    const userId: string = rows[0].id;
    return { id: userId, email, token: signAccessToken(userId, secret) };
  };
  return {
    id,
    branchId,
    admin: await addUser("admin"),
    reception: await addUser("reception"),
    sales: await addUser("sales"),
  };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function pairDevice(
  app: ReturnType<typeof newApp>,
  adminToken: string,
  branchId: string,
) {
  const created = await request(app)
    .post("/api/v1/devices")
    .set(bearer(adminToken))
    .send({ name: "Kiosk", type: "kiosk", orientation: "landscape", branchId })
    .expect(201);
  const paired = await request(app)
    .post("/api/v1/devices/pair")
    .send({ code: created.body.pairingCode })
    .expect(200);
  return {
    id: created.body.device.id as string,
    code: created.body.pairingCode as string,
    token: paired.body.deviceToken as string,
  };
}

/**
 * Techno's account. Only one may exist and test files share the database, so
 * each gets its own users inside it.
 */
export async function createPlatform() {
  await db.query(
    `INSERT INTO dealerships (name_ar, name_en, is_platform)
     VALUES ('تكنو', 'Techno', true) ON CONFLICT DO NOTHING`,
  );
  const { rows } = await db.query<{ id: string }>(
    "SELECT id FROM dealerships WHERE is_platform",
  );
  const id = rows[0]!.id;
  const addUser = async (role: "admin" | "reception") => {
    const user = await db.query<{ id: string }>(
      `WITH branch AS (
         INSERT INTO branches (dealership_id, name_ar, name_en)
         VALUES ($1, gen_random_uuid()::text, gen_random_uuid()::text)
         RETURNING id)
       INSERT INTO users (dealership_id, branch_id, full_name, email, password_hash, role)
       SELECT $1, id, 'Techno', gen_random_uuid() || '@techno.test', 'x', $2
         FROM branch RETURNING id`,
      [id, role],
    );
    return signAccessToken(user.rows[0]!.id, secret);
  };
  return {
    admin: await addUser("admin"),
    reception: await addUser("reception"),
  };
}
