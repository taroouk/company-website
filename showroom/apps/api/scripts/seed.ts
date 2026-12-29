import { randomBytes } from "node:crypto";
import { hashPassword } from "../src/lib/crypto.ts";
import { transaction, type Db } from "../src/lib/db.ts";

/** Local development only. Never a real credential. */
// Never written down: chosen per machine and printed when the accounts are made.
export const devPassword =
  process.env.DEV_PASSWORD || randomBytes(12).toString("base64url");

const branches = [
  { ar: "الشيخ زايد", en: "Sheikh Zayed", key: "zayed" },
  { ar: "التجمع الخامس", en: "Fifth Settlement", key: "tagamoa" },
  { ar: "المعادي", en: "Maadi", key: "maadi" },
];

/** Adds Techno's own account, which manages the company website. */
export async function seedPlatform(db: Db): Promise<boolean> {
  const passwordHash = await hashPassword(devPassword);
  const { rowCount } = await db.query(
    `WITH platform AS (
       INSERT INTO dealerships (name_ar, name_en, logo_url, is_platform)
       VALUES ('تكنو سيلز ديفيلوبر', 'Techno Sales Developer', '/techno-icon.png', true)
       ON CONFLICT DO NOTHING RETURNING id)
     INSERT INTO users (dealership_id, full_name, email, password_hash, role)
     SELECT id, 'فريق تكنو', 'techno@showroom.test', $1, 'admin' FROM platform`,
    [passwordHash],
  );
  return rowCount === 1;
}

/** Fills an empty database; does nothing once any dealership exists. */
export async function seed(db: Db): Promise<boolean> {
  const existing = await db.query(
    "SELECT 1 FROM dealerships WHERE NOT is_platform LIMIT 1",
  );
  if (existing.rowCount) return false;
  const passwordHash = await hashPassword(devPassword);

  await transaction(db, async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO dealerships (name_ar, name_en, logo_url)
       VALUES ('عبد الله موتورز', 'Abdullah Motors', '/dealers/abdullah-motors.png')
       RETURNING id`,
    );
    const dealershipId = rows[0]!.id;
    const addUser = (
      name: string,
      email: string,
      role: string,
      branchId: string | null,
    ) =>
      client.query(
        `INSERT INTO users (dealership_id, branch_id, full_name, email, password_hash, role)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [dealershipId, branchId, name, email, passwordHash, role],
      );

    await addUser("مدير النظام", "admin@showroom.test", "admin", null);
    for (const [i, branch] of branches.entries()) {
      const { rows: created } = await client.query<{ id: string }>(
        `INSERT INTO branches (dealership_id, name_ar, name_en, created_at)
         VALUES ($1, $2, $3, now() + $4 * interval '1 millisecond') RETURNING id`,
        [dealershipId, branch.ar, branch.en, i],
      );
      const id = created[0]!.id;
      await addUser(
        `استقبال ${branch.ar}`,
        `reception.${branch.key}@showroom.test`,
        "reception",
        id,
      );
      await addUser(
        `مبيعات ${branch.ar}`,
        `sales.${branch.key}@showroom.test`,
        "sales",
        id,
      );
    }
  });
  return true;
}
