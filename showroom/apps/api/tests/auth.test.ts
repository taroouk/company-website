import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  bearer,
  createDealership,
  db,
  newApp,
  password,
  secret,
} from "./helpers.ts";

const login = (app: ReturnType<typeof newApp>, email: string, pw = password) =>
  request(app).post("/api/v1/auth/login").send({ email, password: pw });

const cookieOf = (res: request.Response) =>
  (res.headers["set-cookie"] as unknown as string[])[0]!.split(";")[0]!;

const refresh = (app: ReturnType<typeof newApp>, cookie: string) =>
  request(app).post("/api/v1/auth/refresh").set("Cookie", cookie);

describe("login", () => {
  it("returns a working session without leaking the hash", async () => {
    const app = newApp();
    const { admin } = await createDealership();
    const res = await login(app, admin.email.toUpperCase()).expect(200);
    expect(res.body.user).toMatchObject({ id: admin.id, role: "admin" });
    expect(JSON.stringify(res.body)).not.toContain("scrypt");
    expect(res.headers["set-cookie"]![0]).toMatch(/HttpOnly.*SameSite=Strict/);
    await request(app)
      .get("/api/v1/auth/me")
      .set(bearer(res.body.accessToken))
      .expect(200);
  });

  it("answers the same for a wrong password and an unknown email", async () => {
    const app = newApp();
    const { admin } = await createDealership();
    const wrong = await login(app, admin.email, "nope").expect(401);
    const unknown = await login(app, "nobody@example.test").expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it("limits repeated failures", async () => {
    const app = newApp();
    for (let i = 0; i < 10; i++) {
      await login(app, "nobody@example.test").expect(401);
    }
    await login(app, "nobody@example.test").expect(429);
  });
});

describe("access tokens", () => {
  it("rejects expired, forged and unsigned tokens", async () => {
    const app = newApp();
    const { admin } = await createDealership();
    const options = { subject: admin.id };
    const bad = [
      jwt.sign({}, secret, { ...options, expiresIn: -1 }),
      jwt.sign({}, "x".repeat(40), options),
      jwt.sign({}, "", { ...options, algorithm: "none" }),
      "garbage",
    ];
    for (const token of bad) {
      await request(app).get("/api/v1/auth/me").set(bearer(token)).expect(401);
    }
  });
});

describe("refresh", () => {
  it("rotates, tolerates an immediate repeat, and revokes on later reuse", async () => {
    const app = newApp();
    const { admin } = await createDealership();
    const first = cookieOf(await login(app, admin.email));
    const second = cookieOf(await refresh(app, first).expect(200));
    expect(second).not.toBe(first);
    await refresh(app, first).expect(200);

    await db.query(
      "UPDATE refresh_tokens SET rotated_at = now() - interval '1 minute' WHERE user_id = $1 AND rotated_at IS NOT NULL",
      [admin.id],
    );
    await refresh(app, first).expect(401);
    await refresh(app, second).expect(401);
  });

  it("stops working after logout", async () => {
    const app = newApp();
    const { admin } = await createDealership();
    const cookie = cookieOf(await login(app, admin.email));
    await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", cookie)
      .expect(204);
    await refresh(app, cookie).expect(401);
  });
});

describe("deactivation", () => {
  it("cuts off existing access and refresh tokens at once", async () => {
    const app = newApp();
    const { admin, sales } = await createDealership();
    const session = await login(app, sales.email).expect(200);
    await request(app)
      .patch(`/api/v1/users/${sales.id}`)
      .set(bearer(admin.token))
      .send({ isActive: false })
      .expect(200);
    await request(app)
      .get("/api/v1/auth/me")
      .set(bearer(session.body.accessToken))
      .expect(401);
    await refresh(app, cookieOf(session)).expect(401);
    await login(app, sales.email).expect(401);
  });
});
