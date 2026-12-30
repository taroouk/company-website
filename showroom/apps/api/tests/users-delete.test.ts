import request from "supertest";
import { describe, expect, it } from "vitest";
import { bearer, createDealership, newApp, password } from "./helpers.ts";

const app = newApp();
const remove = (token: string, id: string) =>
  request(app).delete(`/api/v1/users/${id}`).set(bearer(token));

describe("deleting a staff account", () => {
  it("removes it, ends its access and frees the email", async () => {
    const dealer = await createDealership();
    const list = async () =>
      (await request(app).get("/api/v1/users").set(bearer(dealer.admin.token)))
        .body;
    const before = await list();
    const { email } = before.data.find(
      (u: { id: string }) => u.id === dealer.sales.id,
    );

    await remove(dealer.admin.token, dealer.sales.id).expect(204);
    expect((await list()).total).toBe(before.total - 1);
    await request(app)
      .get("/api/v1/inventory/summary")
      .set(bearer(dealer.sales.token))
      .expect(401);
    await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(401);
    await request(app)
      .patch(`/api/v1/users/${dealer.sales.id}`)
      .set(bearer(dealer.admin.token))
      .send({ isActive: true })
      .expect(404);
    await request(app)
      .post("/api/v1/users")
      .set(bearer(dealer.admin.token))
      .send({
        fullName: "Again",
        email,
        password: "another-long-password",
        role: "sales",
        branchId: dealer.branchId,
      })
      .expect(201);
  });

  it("is refused for your own account and another showroom's", async () => {
    const dealer = await createDealership();
    const other = await createDealership();
    await remove(dealer.admin.token, dealer.admin.id).expect(409);
    await remove(other.admin.token, dealer.sales.id).expect(404);
  });
});
