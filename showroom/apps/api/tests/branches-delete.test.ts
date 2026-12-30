import request from "supertest";
import { describe, expect, it } from "vitest";
import { bearer, createDealership, newApp } from "./helpers.ts";

const app = newApp();

describe("deleting a branch", () => {
  it("removes an empty one and refuses one in use", async () => {
    const dealer = await createDealership();
    const token = bearer(dealer.admin.token);
    const call = (method: "get" | "post" | "delete", path: string) =>
      request(app)[method](`/api/v1${path}`).set(token);
    const names = { nameAr: "فارغ", nameEn: "Empty" };

    // The only branch.
    await call("delete", `/branches/${dealer.branchId}`).expect(409);
    const { body } = await call("post", "/branches").send(names).expect(201);
    // It has staff.
    await call("delete", `/branches/${dealer.branchId}`).expect(409);
    await call("post", "/devices")
      .send({
        branchId: body.id,
        name: "s",
        type: "kiosk",
        orientation: "landscape",
      })
      .expect(201);

    await call("delete", `/branches/${body.id}`).expect(204);
    const listed = (await call("get", "/branches")).body;
    expect(listed.map((b: { id: string }) => b.id)).toEqual([dealer.branchId]);
    expect((await call("get", "/devices")).body.total).toBe(0);
    const summary = (await call("get", "/inventory/summary")).body;
    expect(summary.byBranch).toHaveLength(1);
    // Nothing can be put in it, and its name is free again.
    await call("post", "/devices")
      .send({
        branchId: body.id,
        name: "s",
        type: "kiosk",
        orientation: "landscape",
      })
      .expect((res) => expect(res.status).toBeGreaterThanOrEqual(400));
    await call("post", "/branches").send(names).expect(201);
  });

  it("still names it on a sold car and a closed customer", async () => {
    const dealer = await createDealership();
    const token = bearer(dealer.admin.token);
    const call = (method: "get" | "post" | "patch" | "delete", path: string) =>
      request(app)[method](`/api/v1${path}`).set(token);
    const names = { nameAr: "المعادي", nameEn: "Maadi" };
    const { body: branch } = await call("post", "/branches")
      .send(names)
      .expect(201);
    await call("post", "/vehicles/import")
      .send({
        rows: [
          {
            make: "Kia",
            model: "Rio",
            trim: "Base",
            year: "2025",
            category: "sedan",
            branch: "Maadi",
            vin: "JTDBR32E720099999",
            exteriorColor: "White",
            interiorColor: "Black",
            condition: "new",
            cashPrice: "900000",
            status: "sold",
          },
        ],
      })
      .expect((res) => expect(res.body.added).toBe(1));
    const { body: lead } = await call("post", "/leads").send({
      name: "A",
      phone: "01000000001",
      purpose: "buy",
      budget: "under_1m",
      timing: "comparing",
      trimId: null,
      category: "suv",
      branchId: branch.id,
    });
    expect(lead).toHaveProperty("salesperson");
    const added = (await call("get", "/leads")).body.data[0];
    await call("patch", `/leads/${added.id}`).send({ status: "closed" });

    await call("delete", `/branches/${branch.id}`).expect(204);
    const named = { branchNameAr: "المعادي", branchNameEn: "Maadi" };
    const car = (await call("get", "/vehicles")).body.data[0];
    expect(car).toMatchObject(named);
    expect((await call("get", "/leads")).body.data[0]).toMatchObject(named);

    const edit = (change: object) =>
      call("patch", `/vehicles/${car.id}`).send({
        branchId: branch.id,
        ...change,
      });
    await edit({ cashPrice: 950_000 }).expect(200);
    // For sale again, it has to be somewhere that exists.
    await edit({ status: "available" }).expect((res) =>
      expect(res.status).toBeGreaterThanOrEqual(400),
    );
  });
});
