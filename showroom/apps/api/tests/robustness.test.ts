import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  bearer,
  createDealership,
  db,
  newApp,
  pairDevice,
  password,
} from "./helpers.ts";

const user = (branchId: string, email: string) => ({
  fullName: "Test",
  email,
  password,
  role: "sales",
  branchId,
});

describe("simultaneous requests", () => {
  it("creates one user when the same email is submitted repeatedly", async () => {
    const app = newApp();
    const { admin, branchId } = await createDealership();
    const body = user(branchId, `race-${branchId}@example.test`);
    const statuses = await Promise.all(
      Array.from({ length: 8 }, async () => {
        const res = await request(app)
          .post("/api/v1/users")
          .set(bearer(admin.token))
          .send(body);
        return res.status;
      }),
    );
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(7);
  });

  it("lets only one screen use a pairing code", async () => {
    const app = newApp();
    const { admin, branchId } = await createDealership();
    const created = await request(app)
      .post("/api/v1/devices")
      .set(bearer(admin.token))
      .send({ name: "K", type: "kiosk", orientation: "landscape", branchId });
    const statuses = await Promise.all(
      Array.from({ length: 6 }, async () => {
        const res = await request(app)
          .post("/api/v1/devices/pair")
          .send({ code: created.body.pairingCode });
        return res.status;
      }),
    );
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
  });

  it("serves many reads at once", async () => {
    const app = newApp();
    const { admin } = await createDealership();
    const statuses = await Promise.all(
      Array.from({ length: 200 }, async () => {
        const res = await request(app)
          .get("/api/v1/users")
          .set(bearer(admin.token));
        return res.status;
      }),
    );
    expect(new Set(statuses)).toEqual(new Set([200]));
  });
});

describe("hostile input", () => {
  it("never answers bad input with a server error", async () => {
    const app = newApp();
    const { admin, branchId } = await createDealership();
    const agent = request(app);
    const send = (method: "post" | "patch", path: string, body: unknown) =>
      agent[method](`/api/v1${path}`)
        .set(bearer(admin.token))
        .set("Content-Type", "application/json")
        .send(JSON.stringify(body));
    const valid = user(branchId, `x-${branchId}@example.test`);
    const responses = await Promise.all([
      send("post", "/users", { ...valid, fullName: "a\u0000b" }),
      send("post", "/users", { ...valid, password: "x".repeat(5000) }),
      send("post", "/users", { ...valid, role: "owner" }),
      send("post", "/users", []),
      send("post", "/users", "text"),
      send("post", "/branches", { nameAr: "\u0000", nameEn: "x" }),
      send("post", "/branches", { nameAr: { $ne: 1 }, nameEn: "x" }),
      send("patch", "/dealership", { theme: { a: "\u0000" } }),
      send("patch", "/dealership", { theme: { "\u0000": "a" } }),
      send("patch", "/users/not-a-uuid", { fullName: "x" }),
      send("patch", "/users/%E0%A4%A", { fullName: "x" }),
      send("post", "/branches", { nameAr: "x".repeat(200_000), nameEn: "x" }),
      request(app).get("/api/v1/users?page=-1").set(bearer(admin.token)),
      request(app).get("/api/v1/users?page=1e9").set(bearer(admin.token)),
      request(app).get("/api/v1/users?page=1&page=2").set(bearer(admin.token)),
      request(app).post("/api/v1/auth/login"),
      request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", 'refresh_token=j:{"a":1}'),
    ]);
    for (const [i, res] of responses.entries()) {
      expect(res.status, `case ${i}`).toBeGreaterThanOrEqual(400);
      expect(res.status, `case ${i}`).toBeLessThan(500);
      expect(res.body.error, `case ${i}`).toHaveProperty("code");
    }
  });

  it("stores SQL and HTML as plain text", async () => {
    const app = newApp();
    const { admin } = await createDealership();
    const nameEn = `'); DROP TABLE users; --<script>alert(1)</script>`;
    const res = await request(app)
      .post("/api/v1/branches")
      .set(bearer(admin.token))
      .send({ nameAr: "فرع ٢", nameEn })
      .expect(201);
    expect(res.body.nameEn).toBe(nameEn);
    await db.query("SELECT 1 FROM users LIMIT 1");
  });

  it("ignores fields a caller must not set", async () => {
    const app = newApp();
    const [a, b] = [await createDealership(), await createDealership()];
    const res = await request(app)
      .post("/api/v1/branches")
      .set(bearer(a.admin.token))
      .send({ nameAr: "س", nameEn: "S", dealershipId: b.id, id: b.branchId })
      .expect(201);
    const { rows } = await db.query(
      "SELECT dealership_id FROM branches WHERE id = $1",
      [res.body.id],
    );
    expect(rows[0].dealership_id).toBe(a.id);
  });
});

describe("closing a branch", () => {
  it("disconnects its screens until it reopens", async () => {
    const app = newApp();
    const { admin, branchId } = await createDealership();
    const device = await pairDevice(app, admin.token, branchId);
    const setActive = (isActive: boolean) =>
      request(app)
        .patch(`/api/v1/branches/${branchId}`)
        .set(bearer(admin.token))
        .send({ isActive })
        .expect(200);
    const status = async () =>
      (await request(app).get("/api/v1/devices/me").set(bearer(device.token)))
        .status;
    await setActive(false);
    expect(await status()).toBe(401);
    await setActive(true);
    expect(await status()).toBe(200);
  });
});
