import type { DealershipStatus, SignupInput } from "@showroom/shared";
import { hashPassword } from "./crypto.ts";
import { transaction, type Db } from "./db.ts";

/** A dealership is only usable with a branch and an owner, so all or nothing. */
export async function createDealership(
  db: Db,
  input: SignupInput,
  status: DealershipStatus,
): Promise<string> {
  const passwordHash = await hashPassword(input.password);
  return transaction(db, async (client) => {
    const dealership = await client.query<{ id: string }>(
      `INSERT INTO dealerships (name_ar, name_en, contact_phone, status)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [input.nameAr, input.nameEn, input.phone, status],
    );
    const { id } = dealership.rows[0]!;
    const branch = await client.query<{ id: string }>(
      `INSERT INTO branches (dealership_id, name_ar, name_en, phone)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [id, input.branchNameAr, input.branchNameEn, input.phone],
    );
    await client.query(
      `INSERT INTO users (dealership_id, branch_id, full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4, $5, 'admin')`,
      [id, branch.rows[0]!.id, input.fullName, input.email, passwordHash],
    );
    return id;
  });
}

export const revokeSessions = `UPDATE refresh_tokens SET revoked_at = now()
  WHERE revoked_at IS NULL AND user_id IN
    (SELECT id FROM users WHERE dealership_id = $1)`;
