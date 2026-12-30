import {
  carCategories,
  createTrimSchema,
  createVehicleSchema,
  updateTrimSchema,
  updateVehicleSchema,
  vehicleFilterSchema,
  type CarCategory,
  type CatalogueCar,
  type Color,
  type InventorySummary,
  type Page,
  type StatusChange,
  type Trim,
  type TrimInput,
  type Vehicle,
  type VehicleInput,
  type VehicleStatus,
} from "@showroom/shared";
import { Router } from "express";
import { z } from "zod";
import {
  buildUpdate,
  transaction,
  type Db,
  type Queryable,
} from "../lib/db.ts";
import { notFound } from "../lib/errors.ts";
import { actorOf, allow, staff } from "../middleware/auth.ts";

/** The development samples; see scripts/sampleInventory.ts. */
const isSample = "v.vin LIKE 'TEST0%'";

type Columns<T> = { [K in keyof T]-?: string };

const trimColumns: Columns<TrimInput> = {
  make: "make",
  model: "model",
  name: "name",
  year: "year",
  category: "category",
  engine: "engine",
  transmission: "transmission",
  horsepower: "horsepower",
  topSpeedKmh: "top_speed_kmh",
  warrantyYears: "warranty_years",
  warrantyKm: "warranty_km",
};
const vehicleColumns: Columns<VehicleInput> = {
  trimId: "trim_id",
  branchId: "branch_id",
  vin: "vin",
  exteriorColorId: "exterior_color_id",
  interiorColorId: "interior_color_id",
  mileageKm: "mileage_km",
  condition: "condition",
  isCertified: "is_certified",
  cashPrice: "cash_price",
  installmentPrice: "installment_price",
  status: "status",
};

const trimSelect = `id, ${Object.entries(trimColumns)
  .map(([key, column]) => `${column} AS "${key}"`)
  .join(", ")}`;

// pg returns numeric as text; prices fit a double exactly.
const vehicleSelect = `v.id, ${Object.entries(vehicleColumns)
  .map(([key, column]) =>
    column.endsWith("_price")
      ? `v.${column}::float8 AS "${key}"`
      : `v.${column} AS "${key}"`,
  )
  .join(", ")},
  t.make, t.model, t.name AS "trimName", t.year, t.category,
  (SELECT name_ar FROM branches WHERE branches.id = v.branch_id) AS "branchNameAr",
  (SELECT name_en FROM branches WHERE branches.id = v.branch_id) AS "branchNameEn",
  ARRAY(SELECT p.id FROM vehicle_photos p WHERE p.vehicle_id = v.id
         ORDER BY p.created_at, p.id) AS "photoIds"`;
const vehicleFrom = "vehicles v JOIN trims t ON t.id = v.trim_id";

/** Column names come from the fixed maps above, never from the request. */
function buildInsert<T extends object>(
  table: string,
  columns: Columns<T>,
  input: T,
  dealershipId: string,
) {
  const keys = Object.keys(columns) as (keyof T)[];
  return {
    text: `INSERT INTO ${table} (dealership_id, ${keys.map((k) => columns[k]).join(", ")})
           VALUES ($1, ${keys.map((_, i) => `$${i + 2}`).join(", ")})
           RETURNING id`,
    values: [dealershipId, ...keys.map((k) => input[k])],
  };
}

export function catalogRoutes(db: Db) {
  const router = Router();

  router.get("/colors", allow(...staff, "device"), async (_req, res) => {
    const { rows } = await db.query<Color>(
      `SELECT id, name_ar AS "nameAr", name_en AS "nameEn", hex
         FROM colors ORDER BY id`,
    );
    res.json(rows);
  });

  router.get("/trims", allow(...staff, "device"), async (req, res) => {
    const { rows } = await db.query<Trim>(
      `SELECT ${trimSelect} FROM trims WHERE dealership_id = $1
        ORDER BY make, model, name, year DESC`,
      [actorOf(req).dealershipId],
    );
    res.json(rows);
  });

  router.post("/trims", allow("admin"), async (req, res) => {
    const input = createTrimSchema.parse(req.body);
    const { rows } = await db.query<{ id: string }>(
      buildInsert("trims", trimColumns, input, actorOf(req).dealershipId),
    );
    const trim: Trim = { id: rows[0]!.id, ...input };
    res.status(201).json(trim);
  });

  router.patch("/trims/:id", allow("admin"), async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const { set, values } = buildUpdate(
      updateTrimSchema.parse(req.body),
      trimColumns,
      3,
    );
    const { rows } = await db.query<Trim>(
      `UPDATE trims SET ${set} WHERE id = $1 AND dealership_id = $2
       RETURNING ${trimSelect}`,
      [id, actorOf(req).dealershipId, ...values],
    );
    if (!rows[0]) throw notFound("Car model");
    res.json(rows[0]);
  });

  return router;
}

async function findVehicle(db: Queryable, id: string, dealershipId: string) {
  const { rows } = await db.query<Vehicle>(
    `SELECT ${vehicleSelect} FROM ${vehicleFrom}
      WHERE v.id = $1 AND v.dealership_id = $2`,
    [id, dealershipId],
  );
  if (!rows[0]) throw notFound("Car");
  return rows[0];
}

const recordStatus = (
  db: Queryable,
  vehicleId: string,
  from: VehicleStatus | null,
  to: VehicleStatus,
  userId: string,
) =>
  db.query(
    `INSERT INTO vehicle_status_history (vehicle_id, from_status, to_status, changed_by)
     VALUES ($1, $2, $3, $4)`,
    [vehicleId, from, to, userId],
  );

export function vehicleRoutes(db: Db) {
  const router = Router();
  router.use(allow(...staff));

  router.get("/", async (req, res) => {
    const { page, pageSize, ...filter } = vehicleFilterSchema.parse(req.query);
    const where = `v.dealership_id = $1
      AND ($2::text IS NULL OR position(lower($2) IN
            lower(concat_ws(' ', t.make, t.model, t.name, t.year, v.vin))) > 0)
      AND ($3::uuid IS NULL OR v.branch_id = $3)
      AND ($4::car_category IS NULL OR t.category = $4)
      AND ($5::car_condition IS NULL OR v.condition = $5)
      AND ($6::vehicle_status IS NULL OR v.status = $6)`;
    const values = [
      actorOf(req).dealershipId,
      filter.q || null,
      filter.branchId ?? null,
      filter.category ?? null,
      filter.condition ?? null,
      filter.status ?? null,
    ];
    const [list, count] = await Promise.all([
      db.query<Vehicle>(
        `SELECT ${vehicleSelect} FROM ${vehicleFrom} WHERE ${where}
          ORDER BY t.make, t.model, t.name, t.year DESC, v.vin
          LIMIT $7 OFFSET $8`,
        [...values, pageSize, (page - 1) * pageSize],
      ),
      db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM ${vehicleFrom} WHERE ${where}`,
        values,
      ),
    ]);
    const body: Page<Vehicle> = {
      data: list.rows,
      page,
      total: count.rows[0]!.total,
    };
    res.json(body);
  });

  router.get("/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    res.json(await findVehicle(db, id, actorOf(req).dealershipId));
  });

  router.get("/:id/history", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    await findVehicle(db, id, actorOf(req).dealershipId);
    const { rows } = await db.query<StatusChange>(
      `SELECT h.id, h.from_status AS "fromStatus", h.to_status AS "toStatus",
              u.full_name AS "changedBy", h.changed_at AS "changedAt"
         FROM vehicle_status_history h LEFT JOIN users u ON u.id = h.changed_by
        WHERE h.vehicle_id = $1 ORDER BY h.id DESC`,
      [id],
    );
    res.json(rows);
  });

  router.post("/", allow("admin"), async (req, res) => {
    const input = createVehicleSchema.parse(req.body);
    const actor = actorOf(req);
    const vehicle = await transaction(db, async (client) => {
      const { rows } = await client.query<{ id: string }>(
        buildInsert("vehicles", vehicleColumns, input, actor.dealershipId),
      );
      const id = rows[0]!.id;
      await recordStatus(client, id, null, input.status, actor.id);
      return findVehicle(client, id, actor.dealershipId);
    });
    res.status(201).json(vehicle);
  });

  router.patch("/:id", allow("admin"), async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const input = updateVehicleSchema.parse(req.body);
    const actor = actorOf(req);
    const { set, values } = buildUpdate(input, vehicleColumns, 3);
    const vehicle = await transaction(db, async (client) => {
      // Locked, so two simultaneous changes are recorded in order.
      const { rows } = await client.query<{ status: VehicleStatus }>(
        `SELECT status FROM vehicles
          WHERE id = $1 AND dealership_id = $2 FOR UPDATE`,
        [id, actor.dealershipId],
      );
      if (!rows[0]) throw notFound("Car");
      await client.query(
        `UPDATE vehicles SET ${set} WHERE id = $1 AND dealership_id = $2`,
        [id, actor.dealershipId, ...values],
      );
      if (input.status && input.status !== rows[0].status) {
        await recordStatus(client, id, rows[0].status, input.status, actor.id);
      }
      return findVehicle(client, id, actor.dealershipId);
    });
    res.json(vehicle);
  });

  return router;
}

export function inventoryRoutes(db: Db) {
  const router = Router();

  router.get("/summary", allow(...staff, "device"), async (req, res) => {
    const { dealershipId } = actorOf(req);
    const [branches, categories, looks] = await Promise.all([
      db.query<InventorySummary["byBranch"][number]>(
        `SELECT b.id, b.name_ar AS "nameAr", b.name_en AS "nameEn",
                count(v.id)::int AS count
           FROM branches b
           LEFT JOIN vehicles v ON v.branch_id = b.id AND v.status <> 'sold'
          WHERE b.dealership_id = $1 AND b.is_active
          GROUP BY b.id ORDER BY b.created_at, b.id`,
        [dealershipId],
      ),
      db.query<{ category: CarCategory; count: number }>(
        `SELECT t.category, count(*)::int AS count
           FROM ${vehicleFrom} JOIN branches b ON b.id = v.branch_id
          WHERE v.dealership_id = $1 AND v.status <> 'sold' AND b.is_active
          GROUP BY t.category`,
        [dealershipId],
      ),
      db.query<Pick<InventorySummary, "colors" | "hasSamples">>(
        `SELECT coalesce(array_agg(DISTINCT c.hex::text), '{}') AS colors,
                coalesce(bool_or(${isSample}), false) AS "hasSamples"
           FROM vehicles v JOIN branches b ON b.id = v.branch_id
           JOIN colors c ON c.id = v.exterior_color_id
          WHERE v.dealership_id = $1 AND v.status <> 'sold' AND b.is_active`,
        [dealershipId],
      ),
    ]);
    const body: InventorySummary = {
      total: branches.rows.reduce((sum, branch) => sum + branch.count, 0),
      byBranch: branches.rows,
      byCategory: Object.fromEntries(
        carCategories.map((category) => [
          category,
          categories.rows.find((row) => row.category === category)?.count ?? 0,
        ]),
      ) as InventorySummary["byCategory"],
      ...looks.rows[0]!,
    };
    res.json(body);
  });

  // For customers, so it leaves out VINs and cars they cannot buy now.
  router.get("/catalogue", allow(...staff, "device"), async (req, res) => {
    const { rows } = await db.query<
      Omit<CatalogueCar, "branches"> & { branchIds: string[] }
    >(
      `SELECT t.id || ':' || v.condition AS id, t.id AS "trimId",
              ${Object.entries(trimColumns)
                .map(([key, column]) => `t.${column} AS "${key}"`)
                .join(", ")},
              v.condition,
              min(v.cash_price)::float8 AS "priceFrom",
              min(coalesce(v.installment_price, v.cash_price))::float8
                AS "financePriceFrom",
              array_agg(DISTINCT v.exterior_color_id) AS "colorIds",
              array_agg(v.branch_id) AS "branchIds",
              ARRAY(SELECT p.id FROM vehicle_photos p
                      JOIN vehicles pv ON pv.id = p.vehicle_id
                      JOIN branches pb ON pb.id = pv.branch_id AND pb.is_active
                     WHERE pv.trim_id = t.id AND pv.condition = v.condition
                       AND pv.status = 'available'
                     ORDER BY p.created_at, p.id LIMIT 8) AS "photoIds",
              bool_or(${isSample}) AS "isSample"
         FROM ${vehicleFrom} JOIN branches b ON b.id = v.branch_id
        WHERE v.dealership_id = $1 AND v.status = 'available' AND b.is_active
        GROUP BY t.id, v.condition
        ORDER BY t.make, t.model, t.name, t.year DESC, v.condition`,
      [actorOf(req).dealershipId],
    );
    const body: CatalogueCar[] = rows.map(({ branchIds, ...car }) => {
      const branches: Record<string, number> = {};
      for (const id of branchIds) branches[id] = (branches[id] ?? 0) + 1;
      return { ...car, branches };
    });
    res.json(body);
  });

  return router;
}
