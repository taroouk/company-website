import pg from "pg";

export type Db = pg.Pool;
export type Queryable = pg.Pool | pg.PoolClient;

export const createPool = (databaseUrl: string): Db =>
  new pg.Pool({ connectionString: databaseUrl, max: 10 });

export async function transaction<T>(
  db: Db,
  run: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Builds the SET clause of a partial update. Column names come from the
 * caller's fixed map, never from request input.
 */
export function buildUpdate<T extends object>(
  input: T,
  columns: { [K in keyof T]-?: string },
  firstParam: number,
): { set: string; values: unknown[] } {
  const entries = (Object.keys(columns) as (keyof T)[]).filter(
    (key) => input[key] !== undefined,
  );
  return {
    set: entries
      .map((key, i) => `${columns[key]} = $${firstParam + i}`)
      .join(", "),
    values: entries.map((key) => input[key]),
  };
}
