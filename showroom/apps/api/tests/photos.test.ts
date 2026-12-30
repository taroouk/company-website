import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { bearer, createDealership, db, newApp } from "./helpers.ts";

const app = newApp();
type Dealer = Awaited<ReturnType<typeof createDealership>>;
const png = Buffer.from("89504e470d0a1a0a00000000", "hex");

let dealer: Dealer;
let other: Dealer;
let serial = 0;

async function addCar(owner: Dealer, branchId = owner.branchId) {
  const res = await request(app)
    .post("/api/v1/vehicles/import")
    .set(bearer(owner.admin.token))
    .send({
      rows: [
        {
          make: "Toyota",
          model: "Corolla",
          trim: "Elite",
          year: "2025",
          category: "sedan",
          branch: "branch",
          vin: `JTDBR32E72${String(++serial).padStart(7, "0")}`,
          exteriorColor: "White",
          interiorColor: "Black",
          condition: "new",
          cashPrice: "1500000",
        },
      ],
    });
  expect(res.body.added).toBe(1);
  const { rows } = await db.query<{ id: string }>(
    `UPDATE vehicles SET branch_id = $2 WHERE id =
       (SELECT id FROM vehicles WHERE dealership_id = $1
         ORDER BY created_at DESC LIMIT 1)
     RETURNING id`,
    [owner.id, branchId],
  );
  return rows[0]!.id;
}

const upload = (token: string, car: string, data = png) =>
  request(app)
    .post(`/api/v1/vehicles/${car}/photos`)
    .set(bearer(token))
    .set("Content-Type", "image/png")
    .send(data);
const remove = (token: string, car: string, photo: string) =>
  request(app)
    .delete(`/api/v1/vehicles/${car}/photos/${photo}`)
    .set(bearer(token));
const read = async (path: string) =>
  (await request(app).get(`/api/v1${path}`).set(bearer(dealer.admin.token)))
    .body;

beforeAll(async () => {
  dealer = await createDealership();
  other = await createDealership();
});

describe("car photos", () => {
  it("are added by staff, shown with the car and removed", async () => {
    const car = await addCar(dealer);
    const { body } = await upload(dealer.sales.token, car).expect(201);
    await upload(dealer.reception.token, car).expect(201);
    expect((await read(`/vehicles/${car}`)).photoIds).toContain(body.id);
    const [group] = await read("/inventory/catalogue");
    expect(group.photoIds).toContain(body.id);
    // Screens load them without signing in.
    await request(app)
      .get(`/api/v1/photos/${body.id}`)
      .expect("Content-Type", "image/png");
    await remove(dealer.sales.token, car, body.id).expect(204);
    await request(app).get(`/api/v1/photos/${body.id}`).expect(404);
  });

  it("refuses other files and a ninth photo", async () => {
    const car = await addCar(dealer);
    await upload(dealer.admin.token, car, Buffer.from("<svg/>")).expect(400);
    for (let i = 0; i < 8; i++) {
      await upload(dealer.admin.token, car).expect(201);
    }
    await upload(dealer.admin.token, car).expect(409);
  });

  it("keeps staff to their branch and everyone to their showroom", async () => {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO branches (dealership_id, name_ar, name_en)
       VALUES ($1, 'آخر', 'Elsewhere') RETURNING id`,
      [dealer.id],
    );
    const car = await addCar(dealer, rows[0]!.id);
    await upload(dealer.sales.token, car).expect(403);
    await upload(other.admin.token, car).expect(404);
    const { body } = await upload(dealer.admin.token, car).expect(201);
    await remove(other.admin.token, car, body.id).expect(404);
    const elsewhere = await addCar(dealer);
    await remove(dealer.admin.token, elsewhere, body.id).expect(404);
  });
});
