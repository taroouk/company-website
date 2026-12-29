import {
  createTrimSchema,
  createVehicleSchema,
  importSchema,
  type ImportColumn,
  type ImportProblem,
  type ImportResult,
} from "@showroom/shared";
import { Router } from "express";
import { transaction, type Db } from "../lib/db.ts";
import { actorOf, allow } from "../middleware/auth.ts";

// The sheet may be filled in Arabic or English.
const words = {
  category: {
    suv: "suv",
    sedan: "sedan",
    سيدان: "sedan",
    luxury: "luxury",
    فاخرة: "luxury",
    ev: "ev",
    كهربائية: "ev",
  },
  condition: { new: "new", زيرو: "new", used: "used", مستعمل: "used" },
  status: {
    "": "available",
    available: "available",
    متاح: "available",
    reserved: "reserved",
    محجوز: "reserved",
    in_transit: "in_transit",
    "قيد النقل": "in_transit",
    sold: "sold",
    مباع: "sold",
  },
} as Record<string, Record<string, string>>;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Digits may be typed as ٠-٩, with thousands separators. */
function toNumber(value: string): number {
  const digits = value
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[,،٬\s]/g, "");
  return digits ? Number(digits) : NaN;
}

export function importRoutes(db: Db) {
  const router = Router();

  // All or nothing, so a corrected sheet can simply be uploaded again.
  router.post("/", allow("admin"), async (req, res) => {
    const { rows } = importSchema.parse(req.body);
    const actor = actorOf(req);
    const { dealershipId } = actor;
    const [branches, colors, existing] = await Promise.all([
      db.query<{ id: string; nameAr: string; nameEn: string }>(
        `SELECT id, name_ar AS "nameAr", name_en AS "nameEn"
           FROM branches WHERE dealership_id = $1 AND is_active`,
        [dealershipId],
      ),
      db.query<{ id: number; nameAr: string; nameEn: string }>(
        `SELECT id, name_ar AS "nameAr", name_en AS "nameEn" FROM colors`,
      ),
      db.query<{ vin: string }>(
        "SELECT vin FROM vehicles WHERE dealership_id = $1",
        [dealershipId],
      ),
    ]);
    const taken = new Set(existing.rows.map((row) => row.vin));
    const problems: ImportProblem[] = [];

    const cars = rows.map((row, index) => {
      const line = index + 2;
      const cell = (column: ImportColumn) => (row[column] ?? "").trim();
      const report = (
        column: ImportColumn,
        reason: ImportProblem["reason"] = cell(column) ? "invalid" : "missing",
      ) => problems.push({ line, column, reason });

      const named = (
        list: { id: string | number; nameAr: string; nameEn: string }[],
        column: ImportColumn,
      ) => {
        const value = cell(column);
        const found = list.find(
          (item) => same(item.nameAr, value) || same(item.nameEn, value),
        );
        if (!found) report(column, value ? "unknown" : "missing");
        return found?.id;
      };
      const word = (column: "category" | "condition" | "status") =>
        words[column]![cell(column).toLowerCase()];

      const trim = createTrimSchema.safeParse({
        make: cell("make"),
        model: cell("model"),
        name: cell("trim"),
        year: toNumber(cell("year")),
        category: word("category"),
        engine: null,
        transmission: null,
        horsepower: null,
        topSpeedKmh: null,
        warrantyYears: null,
        warrantyKm: null,
      });
      const branchId = named(branches.rows, "branch") as string | undefined;
      const exteriorColorId = named(colors.rows, "exteriorColor");
      const interiorColorId = named(colors.rows, "interiorColor");
      const car = createVehicleSchema.omit({ trimId: true }).safeParse({
        // Stand-ins keep the other cells checked when a name is unknown.
        branchId: branchId ?? "00000000-0000-4000-8000-000000000000",
        exteriorColorId: exteriorColorId ?? 1,
        interiorColorId: interiorColorId ?? 1,
        vin: cell("vin"),
        mileageKm: cell("mileage") ? toNumber(cell("mileage")) : 0,
        condition: word("condition"),
        isCertified: false,
        cashPrice: toNumber(cell("cashPrice")),
        installmentPrice: cell("installmentPrice")
          ? toNumber(cell("installmentPrice"))
          : null,
        status: word("status"),
      });

      const columnOf: Record<string, ImportColumn> = {
        name: "trim",
        mileageKm: "mileage",
      };
      for (const result of [trim, car]) {
        for (const issue of result.error?.issues ?? []) {
          const key = String(issue.path[0]);
          report(columnOf[key] ?? (key as ImportColumn));
        }
      }
      const vin = createVehicleSchema.shape.vin.safeParse(cell("vin"));
      if (vin.success) {
        if (taken.has(vin.data)) report("vin", "duplicate");
        taken.add(vin.data);
      }
      return { trim: trim.data, car: car.data };
    });

    if (problems.length) {
      const body: ImportResult = { added: 0, problems: problems.slice(0, 100) };
      res.json(body);
      return;
    }

    await transaction(db, async (client) => {
      for (const { trim, car } of cars) {
        const t = trim!;
        const v = car!;
        const key = [dealershipId, t.make, t.model, t.name, t.year];
        await client.query(
          `INSERT INTO trims (dealership_id, make, model, name, year, category)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
          [...key, t.category],
        );
        const added = await client.query<{ id: string }>(
          `INSERT INTO vehicles (dealership_id, branch_id, trim_id, vin,
             exterior_color_id, interior_color_id, mileage_km, condition,
             cash_price, installment_price, status)
           VALUES ($1, $2,
             (SELECT id FROM trims WHERE dealership_id = $1
                 AND lower(make) = lower($3) AND lower(model) = lower($4)
                 AND lower(name) = lower($5) AND year = $6),
             $7, $8, $9, $10, $11, $12, $13, $14)
           RETURNING id`,
          [
            dealershipId,
            v.branchId,
            ...key.slice(1),
            v.vin,
            v.exteriorColorId,
            v.interiorColorId,
            v.mileageKm,
            v.condition,
            v.cashPrice,
            v.installmentPrice,
            v.status,
          ],
        );
        await client.query(
          `INSERT INTO vehicle_status_history (vehicle_id, to_status, changed_by)
           VALUES ($1, $2, $3)`,
          [added.rows[0]!.id, v.status, actor.id],
        );
      }
    });
    const body: ImportResult = { added: cars.length, problems: [] };
    res.status(201).json(body);
  });

  return router;
}
