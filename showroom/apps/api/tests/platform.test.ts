import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import {
  bearer,
  createDealership,
  createPlatform,
  db,
  newApp,
  pairDevice,
} from "./helpers.ts";

let techno: string;

beforeAll(async () => {
  techno = (await createPlatform()).admin;
});

let serial = 0;
const application = () => ({
  nameAr: "معرض جديد",
  nameEn: "New Motors",
  phone: "01000000000",
  branchNameAr: "الرئيسي",
  branchNameEn: "Main",
  fullName: "Owner",
  email: `owner${++serial}-${Date.now()}@example.test`,
  password: "a-long-password",
});

const app = newApp();
const call = (
  method: "get" | "post" | "patch",
  path: string,
  token?: string,
) => {
  const req = request(app)[method](`/api/v1${path}`);
  return token ? req.set(bearer(token)) : req;
};
const login = (
  on: ReturnType<typeof newApp>,
  email: string,
  password: string,
) => request(on).post("/api/v1/auth/login").send({ email, password });
const find = async (email: string) =>
  (
    await call(
      "get",
      `/platform/dealerships?q=${encodeURIComponent(email)}`,
      techno,
    )
  ).body.data[0];

describe("a showroom signing up", () => {
  it("waits for Techno's approval, and can then be suspended", async () => {
    const own = newApp();
    const input = application();
    await request(own).post("/api/v1/auth/signup").send(input).expect(201);
    const refused = await login(own, input.email, input.password).expect(403);
    expect(refused.body.error.code).toBe("account_pending");

    const dealer = await find(input.email);
    expect(dealer).toMatchObject({
      status: "pending",
      branches: 1,
      users: 1,
      ownerName: "Owner",
    });
    await call("patch", `/platform/dealerships/${dealer.id}`, techno)
      .send({ status: "active" })
      .expect(200);
    const session = await login(own, input.email, input.password).expect(200);
    const token: string = session.body.accessToken;
    const cookie = session.headers["set-cookie"]!;

    await call("patch", `/platform/dealerships/${dealer.id}`, techno)
      .send({ status: "suspended" })
      .expect(200);
    await call("get", "/dealership", token).expect(401);
    await request(own)
      .post("/api/v1/auth/refresh")
      .set("Cookie", cookie)
      .expect(401);
  });

  it("is told when the email is taken, and nothing is left behind", async () => {
    const own = newApp();
    const input = application();
    await request(own).post("/api/v1/auth/signup").send(input).expect(201);
    await request(own)
      .post("/api/v1/auth/signup")
      .send({ ...input, nameEn: `Twice ${serial}` })
      .expect(409);
    const { rowCount } = await db.query(
      "SELECT 1 FROM dealerships WHERE name_en = $1",
      [`Twice ${serial}`],
    );
    expect(rowCount).toBe(0);
  });

  it("does not let a suspended showroom's screen keep working", async () => {
    const dealer = await createDealership();
    const screen = await pairDevice(app, dealer.admin.token, dealer.branchId);
    await call("patch", `/platform/dealerships/${dealer.id}`, techno)
      .send({ status: "suspended" })
      .expect(200);
    await call("get", "/devices/me", screen.token).expect(401);
  });
});

describe("Techno managing showrooms", () => {
  it("creates an active one and resets a password", async () => {
    const input = application();
    const { body } = await call("post", "/platform/dealerships", techno)
      .send(input)
      .expect(201);
    expect(body.status).toBe("active");
    const before = await login(newApp(), input.email, input.password).expect(
      200,
    );
    await call("get", "/auth/me", before.body.accessToken).expect(200);
    const accounts = await call(
      "get",
      `/platform/dealerships/${body.id}/users`,
      techno,
    ).expect(200);
    await call(
      "post",
      `/platform/dealerships/${body.id}/users/${accounts.body[0].id}/password`,
      techno,
    )
      .send({ password: "another-long-password" })
      .expect(204);
    const own = newApp();
    await login(own, input.email, input.password).expect(401);
    await login(own, input.email, "another-long-password").expect(200);
    // The token from before the reset stops at once, not in 15 minutes.
    await call("get", "/auth/me", before.body.accessToken).expect(401);
  });

  it("cannot reset an account through the wrong showroom", async () => {
    const [a, b] = [await createDealership(), await createDealership()];
    await call(
      "post",
      `/platform/dealerships/${a.id}/users/${b.admin.id}/password`,
      techno,
    )
      .send({ password: "another-long-password" })
      .expect(404);
  });
});

describe("a showroom's own data", () => {
  const row = (vin: string, changes = {}) => ({
    make: "Toyota",
    model: "Corolla",
    trim: "Elite",
    year: "2025",
    category: "سيدان",
    branch: "branch",
    vin,
    exteriorColor: "أبيض",
    interiorColor: "Black",
    mileage: "",
    condition: "زيرو",
    cashPrice: "1,500,000",
    installmentPrice: "",
    status: "",
    ...changes,
  });

  it("imports a sheet, sharing one model between its cars", async () => {
    const dealer = await createDealership();
    const { body } = await call("post", "/vehicles/import", dealer.admin.token)
      .send({ rows: [row("JTDBR32E720000001"), row("JTDBR32E720000002")] })
      .expect(201);
    expect(body).toEqual({ added: 2, problems: [] });
    const setup = await call("get", "/dealership/setup", dealer.admin.token);
    expect(setup.body).toMatchObject({ cars: 2, hasLogo: false });
    const trims = await call("get", "/catalog/trims", dealer.admin.token);
    expect(trims.body).toHaveLength(1);
  });

  it("adds nothing when any line is wrong", async () => {
    const dealer = await createDealership();
    const { body } = await call("post", "/vehicles/import", dealer.admin.token)
      .send({
        rows: [
          row("JTDBR32E720000001"),
          row("JTDBR32E720000001", { branch: "nowhere", cashPrice: "free" }),
        ],
      })
      .expect(200);
    expect(body.added).toBe(0);
    expect(body.problems).toEqual(
      expect.arrayContaining([
        { line: 3, column: "branch", reason: "unknown" },
        { line: 3, column: "cashPrice", reason: "invalid" },
        { line: 3, column: "vin", reason: "duplicate" },
      ]),
    );
    const cars = await call("get", "/vehicles", dealer.admin.token);
    expect(cars.body.total).toBe(0);
  });

  it("serves an uploaded logo and refuses other files", async () => {
    const dealer = await createDealership();
    const upload = (data: Buffer) =>
      call("post", "/dealership/logo", dealer.admin.token)
        .set("Content-Type", "image/png")
        .send(data);
    await upload(Buffer.from("<svg/>")).expect(400);
    const png = Buffer.from("89504e470d0a1a0a00000000", "hex");
    const { body } = await upload(png).expect(200);
    await request(app).get(body.logoUrl).expect("Content-Type", "image/png");
  });
});

describe("a Techno employee", () => {
  let employee: string;
  beforeAll(async () => {
    const email = `employee-${Date.now()}@example.test`;
    await call("post", "/users", techno)
      .send({
        fullName: "Employee",
        email,
        password: "a-long-password",
        role: "support",
        branchId: null,
      })
      .expect(201);
    const session = await login(newApp(), email, "a-long-password").expect(200);
    employee = session.body.accessToken;
  });

  it("does the daily work", async () => {
    await call("get", "/auth/me", employee).expect(200);
    await call("get", "/dealership", employee).expect(200);
    await call("get", "/platform/overview", employee).expect(200);
    await call("get", "/website/messages", employee).expect(200);
    const input = application();
    await request(newApp()).post("/api/v1/auth/signup").send(input).expect(201);
    const { id } = await find(input.email);
    await call("patch", `/platform/dealerships/${id}`, employee)
      .send({ status: "active" })
      .expect(200);
  });

  it("cannot stop a showroom, take an account or change the website", async () => {
    const dealer = await createDealership();
    const path = `/platform/dealerships/${dealer.id}`;
    await call("patch", path, employee)
      .send({ status: "suspended" })
      .expect(403);
    await call("patch", path, techno).send({ status: "suspended" }).expect(200);
    await call("patch", path, employee).send({ status: "active" }).expect(403);
    await call("post", `${path}/users/${dealer.admin.id}/password`, employee)
      .send({ password: "another-long-password" })
      .expect(403);
    await call("get", "/users", employee).expect(403);
    await call("get", "/website/settings", employee).expect(403);
    await call("get", "/website/content", employee).expect(403);
    await call("post", "/website/images", employee).expect(403);
    await call("get", "/vehicles", employee).expect(403);
  });

  it("is a role a showroom cannot hand out", async () => {
    const dealer = await createDealership();
    await call("post", "/users", dealer.admin.token)
      .send({
        fullName: "Sneaky",
        email: `sneaky-${Date.now()}@example.test`,
        password: "a-long-password",
        role: "support",
        branchId: null,
      })
      .expect(400);
    await call("patch", `/users/${dealer.sales.id}`, dealer.admin.token)
      .send({ role: "support" })
      .expect(400);
  });
});
