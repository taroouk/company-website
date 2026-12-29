import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  bearer,
  createDealership,
  newApp,
  pairDevice,
  password,
} from "./helpers.ts";

const app = newApp();
const newUser = (branchId: string | null, role = "sales") => ({
  fullName: "منى",
  email: `u${Math.random().toString(36).slice(2)}@example.test`,
  password,
  role,
  branchId,
});

describe("dealership isolation", () => {
  it("never shows or changes another dealership's data", async () => {
    const [a, b] = [await createDealership(), await createDealership()];
    const asA = bearer(a.admin.token);

    const users = await request(app).get("/api/v1/users").set(asA).expect(200);
    expect(users.body.total).toBe(3);
    const branches = await request(app).get("/api/v1/branches").set(asA);
    expect(branches.body.map((x: { id: string }) => x.id)).toEqual([
      a.branchId,
    ]);

    await request(app)
      .patch(`/api/v1/users/${b.sales.id}`)
      .set(asA)
      .send({ isActive: false })
      .expect(404);
    await request(app)
      .patch(`/api/v1/branches/${b.branchId}`)
      .set(asA)
      .send({ nameEn: "Taken" })
      .expect(404);
    await request(app)
      .post("/api/v1/users")
      .set(asA)
      .send(newUser(b.branchId))
      .expect(400);
    await request(app)
      .patch(`/api/v1/users/${a.sales.id}`)
      .set(asA)
      .send({ branchId: b.branchId })
      .expect(400);

    const device = await pairDevice(app, b.admin.token, b.branchId);
    await request(app)
      .patch(`/api/v1/devices/${device.id}`)
      .set(asA)
      .send({ name: "Taken" })
      .expect(404);
    await request(app)
      .post(`/api/v1/devices/${device.id}/pairing-code`)
      .set(asA)
      .expect(404);
  });
});

describe("users", () => {
  it("creates a user who can sign in, and rejects a duplicate email", async () => {
    const { admin, branchId } = await createDealership();
    const input = newUser(branchId);
    const post = () =>
      request(app).post("/api/v1/users").set(bearer(admin.token)).send(input);
    const created = await post().expect(201);
    expect(created.body).toMatchObject({ fullName: "منى", branchId });
    await request(app)
      .post("/api/v1/auth/login")
      .send({ email: input.email, password })
      .expect(200);
    expect((await post().expect(409)).body.error.code).toBe("already_exists");
  });

  it("requires a branch for non-admins, on create and on update", async () => {
    const { admin, sales } = await createDealership();
    const created = await request(app)
      .post("/api/v1/users")
      .set(bearer(admin.token))
      .send(newUser(null))
      .expect(400);
    expect(created.body.error.fields).toHaveProperty("branchId");
    const updated = await request(app)
      .patch(`/api/v1/users/${sales.id}`)
      .set(bearer(admin.token))
      .send({ branchId: null })
      .expect(400);
    expect(updated.body.error.fields).toHaveProperty("branchId");
  });

  it("stops admins locking themselves out", async () => {
    const { admin } = await createDealership();
    for (const change of [{ isActive: false }, { role: "sales" }]) {
      await request(app)
        .patch(`/api/v1/users/${admin.id}`)
        .set(bearer(admin.token))
        .send(change)
        .expect(409);
    }
  });

  it("lets a rep change their own availability", async () => {
    const { sales } = await createDealership();
    const res = await request(app)
      .patch("/api/v1/users/me/availability")
      .set(bearer(sales.token))
      .send({ isAvailable: false })
      .expect(200);
    expect(res.body).toMatchObject({ id: sales.id, isAvailable: false });
  });
});

describe("branches and branding", () => {
  it("hides closed branches from everyone but admins", async () => {
    const { admin, reception, branchId } = await createDealership();
    await request(app)
      .patch(`/api/v1/branches/${branchId}`)
      .set(bearer(admin.token))
      .send({ isActive: false })
      .expect(200);
    const count = async (token: string) =>
      (await request(app).get("/api/v1/branches").set(bearer(token))).body
        .length;
    expect(await count(admin.token)).toBe(1);
    expect(await count(reception.token)).toBe(0);
  });

  it("updates branding and refuses script URLs", async () => {
    const { admin } = await createDealership();
    const patch = (body: object) =>
      request(app)
        .patch("/api/v1/dealership")
        .set(bearer(admin.token))
        .send(body);
    const res = await patch({ nameEn: "New", theme: { mode: "dark" } });
    expect(res.body).toMatchObject({ nameEn: "New", theme: { mode: "dark" } });
    await patch({ logoUrl: "javascript:alert(1)" }).expect(400);
    await patch({ logoUrl: "//evil.example/x.png" }).expect(400);
    await patch({}).expect(400);
  });
});

describe("devices", () => {
  it("pairs once per code, and replaces the token on re-pairing", async () => {
    const { admin, branchId } = await createDealership();
    const device = await pairDevice(app, admin.token, branchId);
    const pair = (code: string) =>
      request(app).post("/api/v1/devices/pair").send({ code });
    const me = (token: string) =>
      request(app).get("/api/v1/devices/me").set(bearer(token));

    await pair(device.code).expect(400);
    expect((await me(device.token).expect(200)).body.id).toBe(device.id);

    const next = await request(app)
      .post(`/api/v1/devices/${device.id}/pairing-code`)
      .set(bearer(admin.token))
      .expect(200);
    await me(device.token).expect(200);
    const again = await pair(next.body.pairingCode).expect(200);
    await me(device.token).expect(401);
    await me(again.body.deviceToken).expect(200);
  });

  it("shows each screen the content its admin chose", async () => {
    const { admin, branchId } = await createDealership();
    const other = await createDealership();
    const device = await pairDevice(app, admin.token, branchId);
    const me = async () =>
      (
        await request(app)
          .get("/api/v1/devices/me")
          .set(bearer(device.token))
          .expect(200)
      ).body;
    const save = (token: string, content: object) =>
      request(app)
        .patch(`/api/v1/devices/${device.id}`)
        .set(bearer(token))
        .send({ content });
    const content = {
      sections: ["offers", "cars"],
      welcomeAr: "أهلًا",
      welcomeEn: "Welcome",
      tickerAr: "",
      tickerEn: "",
    };

    const before = await me();
    expect(before.content.sections).toHaveLength(4);
    expect(before.branch).toEqual({ nameAr: "فرع", nameEn: "Branch" });

    await save(admin.token, content).expect(200);
    expect((await me()).content).toEqual(content);

    await save(admin.token, { ...content, sections: [] }).expect(400);
    await save(admin.token, { ...content, sections: ["x"] }).expect(400);
    await save(admin.token, {
      ...content,
      sections: ["cars", "cars"],
    }).expect(400);
    await save(admin.token, { sections: ["cars"] }).expect(400);
    await save(other.admin.token, content).expect(404);
    await save(device.token, content).expect(403);
    expect((await me()).content).toEqual(content);
  });

  it("lets only its own admin cancel a code or unpair a screen", async () => {
    const { admin, branchId } = await createDealership();
    const other = await createDealership();
    const device = await pairDevice(app, admin.token, branchId);
    const act = (token: string, action: string) =>
      request(app)
        .post(`/api/v1/devices/${device.id}/${action}`)
        .set(bearer(token));
    const pair = (code: string) =>
      request(app).post("/api/v1/devices/pair").send({ code });
    const me = () =>
      request(app).get("/api/v1/devices/me").set(bearer(device.token));
    const newCode = async () =>
      (await act(admin.token, "pairing-code").expect(200)).body
        .pairingCode as string;

    const cancelled = await newCode();
    expect((await me()).body.hasPairingCode).toBe(true);
    await act(other.admin.token, "cancel-code").expect(404);
    await act(other.admin.token, "unpair").expect(404);
    await act(admin.token, "cancel-code").expect(204);
    await pair(cancelled).expect(400);
    // Cancelling a code leaves the connected screen alone.
    expect((await me().expect(200)).body.hasPairingCode).toBe(false);

    const unused = await newCode();
    await act(admin.token, "unpair").expect(204);
    await me().expect(401);
    await pair(unused).expect(400);
    await pair(await newCode()).expect(200);
  });

  it("rejects deactivated devices", async () => {
    const { admin, branchId } = await createDealership();
    const device = await pairDevice(app, admin.token, branchId);
    await request(app)
      .patch(`/api/v1/devices/${device.id}`)
      .set(bearer(admin.token))
      .send({ isActive: false })
      .expect(200);
    await request(app)
      .get("/api/v1/devices/me")
      .set(bearer(device.token))
      .expect(401);
  });
});

it("reports malformed JSON and unknown routes in the standard shape", async () => {
  const bad = await request(app)
    .post("/api/v1/auth/login")
    .set("Content-Type", "application/json")
    .send("{nope")
    .expect(400);
  expect(bad.body.error.code).toBe("bad_request");
  const { admin } = await createDealership();
  const lost = await request(app)
    .get("/api/v1/nope")
    .set(bearer(admin.token))
    .expect(404);
  expect(lost.body.error.code).toBe("not_found");
});
