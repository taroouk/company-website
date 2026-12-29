import type { CarCategory, VehicleStatus } from "@showroom/shared";
import { transaction, type Db } from "../src/lib/db.ts";

/** Every sample car's VIN starts with this, so they can all be found later. */
export const sampleVinPrefix = "TEST";

type SampleTrim = [
  make: string,
  model: string,
  name: string,
  category: CarCategory,
  price: number,
  specs?: {
    engine?: string;
    transmission?: string;
    horsepower?: number;
    topSpeedKmh?: number;
    warrantyYears?: number;
    warrantyKm?: number;
  },
];

// Cars and prices from the reference mockups, except the last four, whose
// prices are placeholders.
const trims: SampleTrim[] = [
  ["Mercedes-Benz", "GLE", "450 4MATIC", "suv", 6_450_000],
  ["BMW", "X5", "xDrive40i", "suv", 4_600_000],
  ["Land Rover", "Range Rover Sport", "HSE", "suv", 8_200_000],
  ["BMW", "5 Series", "520i Luxury Line", "sedan", 4_250_000],
  ["Porsche", "Cayenne", "Coupe", "luxury", 9_100_000],
  [
    "Land Rover",
    "Range Rover",
    "Autobiography LWB",
    "luxury",
    8_450_000,
    {
      engine: "4.4L Twin-Turbo V8",
      transmission: "Automatic 8-Speed AWD",
      horsepower: 530,
      topSpeedKmh: 250,
      warrantyYears: 5,
      warrantyKm: 150_000,
    },
  ],
  ["Mercedes-Benz", "S-Class", "S580 Maybach", "luxury", 11_200_000],
  ["Lamborghini", "Urus", "S", "luxury", 16_800_000],
  ["Cadillac", "Escalade", "V-Series", "luxury", 9_600_000],
  ["Toyota", "Fortuner", "4x4", "suv", 3_000_000],
  ["Audi", "A6", "45 TFSI", "sedan", 4_000_000],
  ["Mercedes-Benz", "C-Class", "C200", "sedan", 3_800_000],
  ["BMW", "iX", "xDrive50", "ev", 5_500_000],
];
const stock = { "Sheikh Zayed": 48, "Fifth Settlement": 62, Maadi: 38 };
const soldPerBranch = 2;
const exterior = [1, 2, 4, 6, 7];
const interior = [2, 10, 9];

/** Local development only. Does nothing once the catalogue has any car. */
export async function seedInventory(db: Db): Promise<boolean> {
  const { rows: branches } = await db.query<{
    id: string;
    dealershipId: string;
    name: keyof typeof stock;
  }>(
    `SELECT id, dealership_id AS "dealershipId", name_en AS name FROM branches
      WHERE name_en = ANY($1) AND NOT EXISTS (SELECT 1 FROM trims)
      ORDER BY created_at, id`,
    [Object.keys(stock)],
  );
  if (!branches[0]) return false;

  await transaction(db, async (client) => {
    const trimIds: string[] = [];
    for (const [make, model, name, category, , specs = {}] of trims) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO trims (dealership_id, make, model, name, year, category, engine,
                            transmission, horsepower, top_speed_kmh, warranty_years, warranty_km)
         VALUES ($1, $2, $3, $4, 2024, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
        [
          branches[0]!.dealershipId,
          make,
          model,
          name,
          category,
          specs.engine,
          specs.transmission,
          specs.horsepower,
          specs.topSpeedKmh,
          specs.warrantyYears,
          specs.warrantyKm,
        ],
      );
      trimIds.push(rows[0]!.id);
    }

    let n = 0;
    for (const branch of branches) {
      const inStock = stock[branch.name];
      for (let i = 0; i < inStock + soldPerBranch; i++, n++) {
        const trim = n % trims.length;
        const used = n % 10 === 3;
        const status: VehicleStatus =
          i >= inStock
            ? "sold"
            : n % 9 === 4
              ? "reserved"
              : n % 17 === 5
                ? "in_transit"
                : "available";
        const { rows } = await client.query<{ id: string }>(
          `INSERT INTO vehicles (dealership_id, branch_id, trim_id, vin, exterior_color_id,
                                 interior_color_id, mileage_km, condition, is_certified,
                                 cash_price, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
          [
            branch.dealershipId,
            branch.id,
            trimIds[trim],
            sampleVinPrefix + String(n + 1).padStart(13, "0"),
            exterior[n % exterior.length],
            interior[n % interior.length],
            used ? 15_000 + n * 100 : 0,
            used ? "used" : "new",
            used,
            used ? trims[trim]![4] * 0.8 : trims[trim]![4],
            status,
          ],
        );
        await client.query(
          "INSERT INTO vehicle_status_history (vehicle_id, to_status) VALUES ($1, $2)",
          [rows[0]!.id, status],
        );
      }
    }
  });
  return true;
}
