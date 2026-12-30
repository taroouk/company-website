import request from "supertest";
import { describe, expect, it } from "vitest";
import { signAccessToken } from "../src/middleware/auth.ts";
import { bearer, createDealership, db, newApp, secret } from "./helpers.ts";

const app = newApp();

async function setup() {
  const dealer = await createDealership();
  const call = (
    token: string,
    method: "get" | "post" | "patch",
    path: string,
  ) => request(app)[method](`/api/v1${path}`).set(bearer(token));
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO users (dealership_id, branch_id, full_name, email, password_hash, role)
     SELECT dealership_id, branch_id, 'second', id || '.second@x.test', password_hash, role
       FROM users WHERE id = $1 RETURNING id`,
    [dealer.sales.id],
  );
  const second = signAccessToken(rows[0]!.id, secret);
  const add = (assignedTo?: string) =>
    call(dealer.admin.token, "post", "/leads")
      .send({
        name: "A",
        phone: "01000000001",
        purpose: "buy",
        budget: "under_1m",
        timing: "comparing",
        trimId: null,
        category: "suv",
        branchId: dealer.branchId,
        assignedTo,
      })
      .expect(201);
  const first = async (token: string) =>
    (await call(token, "get", "/leads")).body.data[0];
  return { dealer, call, second, add, first };
}

describe("taking on a customer", () => {
  it("gives a waiting one to whoever presses first", async () => {
    const { dealer, call, second, add, first } = await setup();
    // Nobody is free, so it waits.
    await db.query(
      "UPDATE users SET is_available = false WHERE dealership_id = $1",
      [dealer.id],
    );
    await add();
    const waiting = await first(dealer.sales.token);
    expect(waiting).toMatchObject({ assignedTo: null, phone: "" });
    await call(dealer.sales.token, "patch", `/leads/${waiting.id}`)
      .send({ status: "closed" })
      .expect(403);

    const both = await Promise.all(
      [dealer.sales.token, second].map((token) =>
        call(token, "post", `/leads/${waiting.id}/claim`),
      ),
    );
    expect(both.map((res) => res.status).sort()).toEqual([200, 409]);
    const won = both.find((res) => res.status === 200)!.body;
    expect(won.phone).toBe("01000000001");
    expect(won.acceptedAt).toBeTruthy();
    const winner = both[0]!.status === 200 ? dealer.sales.token : second;
    const loser = winner === second ? dealer.sales.token : second;
    expect(await first(loser)).toBeUndefined();
    // Pressing again changes nothing.
    await call(winner, "post", `/leads/${waiting.id}/claim`).expect(200);
  });

  it("is asked again when the customer is handed on", async () => {
    const { dealer, call, second, add, first } = await setup();
    await add(dealer.sales.id);
    const mine = await first(dealer.sales.token);
    await call(second, "post", `/leads/${mine.id}/claim`).expect(409);
    await call(dealer.sales.token, "post", `/leads/${mine.id}/claim`).expect(
      200,
    );
    const {
      rows: [other],
    } = await db.query<{ id: string }>(
      "SELECT id FROM users WHERE dealership_id = $1 AND full_name = 'second'",
      [dealer.id],
    );
    const res = await call(dealer.admin.token, "patch", `/leads/${mine.id}`)
      .send({ assignedTo: other!.id })
      .expect(200);
    expect(res.body.acceptedAt).toBeNull();
  });

  it("is recorded by the manager once someone has the customer", async () => {
    const { dealer, call, add, first } = await setup();
    await db.query(
      "UPDATE users SET is_available = false WHERE dealership_id = $1",
      [dealer.id],
    );
    await add();
    const { id } = await first(dealer.admin.token);
    const claim = () => call(dealer.admin.token, "post", `/leads/${id}/claim`);
    await claim().expect(409);
    await call(dealer.admin.token, "patch", `/leads/${id}`)
      .send({ assignedTo: dealer.sales.id })
      .expect(200);
    const res = await claim().expect(200);
    expect(res.body).toMatchObject({ assignedTo: dealer.sales.id });
    expect(res.body.acceptedAt).toBeTruthy();
  });
});
