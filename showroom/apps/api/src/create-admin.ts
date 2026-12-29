/**
 * Adds a Techno admin, and Techno's own account on a new database. Run on the
 * server: ADMIN_EMAIL=… ADMIN_NAME=… node dist/create-admin.js
 * The password comes from ADMIN_PASSWORD, or one is made up and printed once.
 */
import { z } from "zod";
import { hashPassword, randomToken } from "./lib/crypto.ts";
import { createPool, transaction } from "./lib/db.ts";

const env = z
  .object({
    DATABASE_URL: z.string().min(1),
    ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
    ADMIN_NAME: z.string().trim().min(1).max(120),
    ADMIN_PASSWORD: z.string().min(10).max(200).optional(),
  })
  .parse(process.env);
const password = env.ADMIN_PASSWORD ?? randomToken().slice(0, 16);
const passwordHash = await hashPassword(password);

const db = createPool(env.DATABASE_URL);
try {
  await transaction(db, async (client) => {
    await client.query(
      `INSERT INTO dealerships (name_ar, name_en, logo_url, is_platform)
       VALUES ('تكنو سيلز ديفيلوبر', 'Techno Sales Developer', '/techno-icon.png', true)
       ON CONFLICT DO NOTHING`,
    );
    // A taken email fails here, and leaves nothing behind.
    await client.query(
      `INSERT INTO users (dealership_id, full_name, email, password_hash, role)
       SELECT id, $1, $2, $3, 'admin' FROM dealerships WHERE is_platform`,
      [env.ADMIN_NAME, env.ADMIN_EMAIL, passwordHash],
    );
  });
} finally {
  await db.end();
}
console.log(`Techno admin added: ${env.ADMIN_EMAIL}`);
if (!env.ADMIN_PASSWORD) console.log(`Password (shown once): ${password}`);
