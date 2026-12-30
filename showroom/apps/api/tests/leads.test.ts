import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { bearer, createDealership, db, newApp, pairDevice } from "./helpers.ts";

const app = newApp();
type Dealer = Awaited<ReturnType<typeof createDealership>>;
const customer = {
  name: "Customer",
  phone: "0100 123 4567",
  purpose: "finance",
  budget: "1m_2m",
  timing: "this_week",
  trimId: null,
  category: "sedan",
};

let dealer: Dealer;
let screen: string;

const get = (token: string, path = "") =>
  request(app).get(`/api/v1/leads${path}`).set(bearer(token));
const patch = (token: string, id: string, body: object) =>
  request(app).patch(`/api/v1/leads/${id}`).set(bearer(token)).send(body);
const register = (body = {}) =>
  request(app)
    .post("/api/v1/leads")
    .set(bearer(screen))
    .send({ ...customer, ...body });

async function addSales(name: string, branchId = dealer.branchId) {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO users (dealership_id, branch_id, full_name, email, password_hash, role)
     VALUES ($1, $2, $3, gen_random_uuid() || '@example.test', 'x', 'sales') RETURNING id`,
    [dealer.id, branchId, name],
  );
  return rows[0]!.id;
}
async function addBranch() {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO branches (dealership_id, name_ar, name_en)
     VALUES ($1, 'آخر', 'Other') RETURNING id`,
    [dealer.id],
  );
  return rows[0]!.id;
}

beforeEach(async () => {
  dealer = await createDealership();
  screen = (await pairDevice(app, dealer.admin.token, dealer.branchId)).token;
});

describe("registering on a screen", () => {
  it("takes turns between the branch's sales staff", async () => {
    await addSales("second");
    await addSales("elsewhere", await addBranch());
    const names = [];
    for (let i = 0; i < 4; i++) {
      names.push((await register().expect(201)).body.salesperson);
    }
    expect(new Set(names.slice(0, 2))).toEqual(new Set(["sales", "second"]));
    expect(names.slice(2)).toEqual(names.slice(0, 2));
  });

  it("skips staff who are unavailable, and still registers", async () => {
    await request(app)
      .patch("/api/v1/users/me/availability")
      .set(bearer(dealer.sales.token))
      .send({ isAvailable: false })
      .expect(200);
    expect((await register().expect(201)).body).toEqual({ salesperson: null });
    const { body } = await get(dealer.reception.token).expect(200);
    expect(body.data[0]).toMatchObject({ name: "Customer", assignedTo: null });
  });

  it.each([
    ["an empty name", { name: " " }],
    ["a wrong phone", { phone: "abc" }],
    ["an unknown budget", { budget: "lots" }],
  ])("refuses %s", async (_what, change) => {
    await register(change).expect(400);
  });

  it("keeps the car, and refuses another dealership's", async () => {
    const addTrim = async (owner: Dealer) =>
      (
        await db.query<{ id: string }>(
          `INSERT INTO trims (dealership_id, make, model, name, year, category)
           VALUES ($1, 'BMW', 'X5', 'M', 2024, 'suv') RETURNING id`,
          [owner.id],
        )
      ).rows[0]!.id;
    await register({ trimId: await addTrim(dealer) }).expect(201);
    const { body } = await get(dealer.admin.token);
    expect(body.data[0].car).toBe("BMW X5 M 2024");
    await register({ trimId: await addTrim(await createDealership()) }).expect(
      400,
    );
  });
});

describe("following customers up", () => {
  it("shows each person only the customers they may see", async () => {
    await register().expect(201);
    const { body } = await get(dealer.sales.token).expect(200);
    expect(body.total).toBe(1);
    const id: string = body.data[0].id;

    const other = await createDealership();
    expect((await get(other.admin.token)).body.total).toBe(0);
    await patch(other.admin.token, id, { status: "closed" }).expect(404);

    const colleague = await addSales("colleague");
    await patch(dealer.reception.token, id, { assignedTo: colleague }).expect(
      200,
    );
    expect((await get(dealer.sales.token)).body.total).toBe(0);
    await patch(dealer.sales.token, id, { status: "closed" }).expect(404);

    await db.query("UPDATE users SET branch_id = $2 WHERE id = $1", [
      dealer.reception.id,
      await addBranch(),
    ]);
    expect((await get(dealer.reception.token)).body.total).toBe(0);
    expect((await get(dealer.reception.token, "/salespeople")).body).toEqual(
      [],
    );
    expect((await get(dealer.admin.token)).body.total).toBe(1);
  });

  it("lets sales change the status but not who has the customer", async () => {
    await register().expect(201);
    const { id } = (await get(dealer.sales.token)).body.data[0];
    const { body } = await patch(dealer.sales.token, id, {
      status: "contacted",
    }).expect(200);
    expect(body).toMatchObject({ status: "contacted", salesperson: "sales" });
    await patch(dealer.sales.token, id, {
      assignedTo: dealer.sales.id,
    }).expect(403);
    expect((await get(dealer.sales.token, "?status=new")).body.total).toBe(0);
  });

  it("only assigns active sales staff of the same branch", async () => {
    await register().expect(201);
    const { id } = (await get(dealer.admin.token)).body.data[0];
    const left = await addSales("left");
    await db.query("UPDATE users SET is_active = false WHERE id = $1", [left]);
    const elsewhere = await addSales("elsewhere", await addBranch());
    for (const assignedTo of [dealer.reception.id, left, elsewhere]) {
      await patch(dealer.admin.token, id, { assignedTo }).expect(400);
    }
  });
});

describe("what the customer asked for", () => {
  const add = (token: string, body = {}) =>
    request(app)
      .post("/api/v1/leads")
      .set(bearer(token))
      .send({ ...customer, ...body });
  const first = async () => (await get(dealer.admin.token)).body.data[0];

  it("keeps the type of car and the down payment", async () => {
    await register({ category: "suv", downPayment: 250_000 }).expect(201);
    expect(await first()).toMatchObject({
      category: "suv",
      downPayment: 250_000,
    });
  });

  it("needs a car or a type of car", async () => {
    const res = await register({ category: null }).expect(400);
    expect(res.body.error.fields).toHaveProperty("category");
  });

  it("lets reception add one, to its own branch only", async () => {
    const other = await addBranch();
    const res = await add(dealer.reception.token, { branchId: other });
    expect(res.status).toBe(201);
    expect((await first()).branchId).toBe(dealer.branchId);
    expect(res.body.salesperson).toBe("sales");
  });

  it("lets an admin choose the branch and salesperson, if they match", async () => {
    const branchId = await addBranch();
    const assignedTo = await addSales("there", branchId);
    await add(dealer.admin.token, {
      branchId: dealer.branchId,
      assignedTo,
    }).expect(400);
    const res = await add(dealer.admin.token, { branchId, assignedTo });
    expect(res.body.salesperson).toBe("there");
    await add(dealer.admin.token).expect(400);
  });

  it("ignores a screen asking for a salesperson", async () => {
    const chosen = await addSales("chosen", await addBranch());
    const res = await register({ assignedTo: chosen }).expect(201);
    expect(res.body.salesperson).toBe("sales");
  });
});
