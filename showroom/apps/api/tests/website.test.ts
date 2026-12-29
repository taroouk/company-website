import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { signAccessToken } from "../src/middleware/auth.ts";
import {
  bearer,
  createDealership,
  createPlatform,
  db,
  newApp,
  pairDevice,
  secret,
} from "./helpers.ts";

const png = Buffer.from("89504e470d0a1a0a0000", "hex");
const message = {
  topic: "Request a Quote",
  name: "Visitor",
  email: "visitor@example.test",
  phone: "+20 100 123 4567",
  message: "Hello",
};
const fields = [
  { key: "hero.*.headline", kind: "text", ar: "أصل", en: "Original" },
  { key: "images.hero", kind: "image", ar: "/a.jpg", en: "/a.jpg" },
];

let site: Server;
let websiteUrl: string;
let techno: string;
let technoReception: string;
let dealer: Awaited<ReturnType<typeof createDealership>>;
let sent: { to: string; name: string }[] = [];
let mailFails = false;

const app = () =>
  createApp(
    db,
    {
      NODE_ENV: "test",
      DATABASE_URL: "",
      JWT_SECRET: secret,
      HOST: "127.0.0.1",
      PORT: 0,
      TRUST_PROXY: 0,
      WEBSITE_URL: websiteUrl,
    },
    async (to, { name }) => {
      if (mailFails) throw new Error("mail is down");
      sent.push({ to, name });
    },
  );

beforeAll(async () => {
  site = createServer((_req, res) => res.end(JSON.stringify(fields)));
  await new Promise<void>((done) => site.listen(0, "127.0.0.1", done));
  websiteUrl = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;

  dealer = await createDealership();
  const platform = await createPlatform();
  techno = platform.admin;
  technoReception = platform.reception;
});
afterAll(() => site.close());
beforeEach(() => {
  sent = [];
  mailFails = false;
});

const as = (token: string) => ({
  get: (path: string) =>
    request(app()).get(`/api/v1/website${path}`).set(bearer(token)),
  patch: (path: string, body: object) =>
    request(app())
      .patch(`/api/v1/website${path}`)
      .set(bearer(token))
      .send(body),
});
const submit = (body: object) =>
  request(app()).post("/api/v1/website/messages").send(body);

describe("who may manage the website", () => {
  const routes = [
    ["get", "/messages"],
    ["patch", `/messages/${randomUUID()}`],
    ["get", "/content"],
    ["patch", "/content"],
    ["post", "/images"],
    ["get", "/settings"],
    ["patch", "/settings"],
  ] as const;

  it.each(routes)("%s %s is for Techno admins only", async (method, path) => {
    const url = `/api/v1/website${path}`;
    const device = await pairDevice(
      newApp(),
      dealer.admin.token,
      dealer.branchId,
    );
    expect((await request(app())[method](url)).status).toBe(401);
    for (const token of [
      dealer.admin.token,
      dealer.reception.token,
      dealer.sales.token,
      technoReception,
      device.token,
    ]) {
      const { status } = await request(app())[method](url).set(bearer(token));
      expect(status).toBe(403);
    }
    const allowed = await request(app())[method](url).set(bearer(techno));
    expect([200, 400, 404]).toContain(allowed.status);
  });

  it("tells the dashboard who works for Techno", async () => {
    const me = (token: string) =>
      request(app()).get("/api/v1/auth/me").set(bearer(token));
    expect((await me(techno)).body.isPlatform).toBe(true);
    expect((await me(dealer.admin.token)).body.isPlatform).toBe(false);
  });

  it("allows only one Techno account", async () => {
    await expect(
      db.query("UPDATE dealerships SET is_platform = true WHERE id = $1", [
        dealer.id,
      ]),
    ).rejects.toMatchObject({ code: "23505" });
  });

  it("does not let a dealership make itself Techno", async () => {
    await request(app())
      .patch("/api/v1/dealership")
      .set(bearer(dealer.admin.token))
      .send({ nameEn: "Dealer", isPlatform: true });
    const { rows } = await db.query(
      "SELECT is_platform FROM dealerships WHERE id = $1",
      [dealer.id],
    );
    expect(rows[0].is_platform).toBe(false);
  });
});

describe("messages", () => {
  it("stores a visitor's message and lets Techno mark it", async () => {
    const name = `Visitor ${randomUUID()}`;
    const answer = await submit({ ...message, name }).expect(201);
    expect(answer.headers["access-control-allow-origin"]).toBe("*");

    const list = await as(techno).get("/messages?status=new").expect(200);
    const saved = list.body.data[0];
    expect(saved).toMatchObject({ ...message, name, status: "new" });

    const marked = await as(techno)
      .patch(`/messages/${saved.id}`, { status: "replied" })
      .expect(200);
    expect(marked.body.status).toBe("replied");
    const left = await as(techno).get("/messages?status=new").expect(200);
    expect(left.body.data).not.toContainEqual(
      expect.objectContaining({ id: saved.id }),
    );
  });

  it("answers the browser's check before a cross-site message", async () => {
    const answer = await request(app())
      .options("/api/v1/website/messages")
      .expect(204);
    expect(answer.headers["access-control-allow-headers"]).toBe("Content-Type");
  });

  it.each([
    ["no name", { name: " " }],
    ["a wrong email", { email: "nobody" }],
    ["a wrong phone", { phone: "call me" }],
    ["no message", { message: "" }],
    ["a message that is too long", { message: "x".repeat(4001) }],
  ])("refuses %s", async (_what, change) => {
    await submit({ ...message, ...change }).expect(400);
  });

  it("drops what a bot sends, without saying so", async () => {
    const name = `Bot ${randomUUID()}`;
    await submit({ ...message, name, company: "Spam Ltd" }).expect(201);
    const { rows } = await db.query(
      "SELECT 1 FROM website_messages WHERE name = $1",
      [name],
    );
    expect(rows).toHaveLength(0);
  });

  it("limits how many one visitor can send", async () => {
    const one = app();
    const send = () =>
      request(one).post("/api/v1/website/messages").send(message);
    for (let i = 0; i < 10; i++) await send().expect(201);
    expect((await send()).body.error.code).toBe("too_many_attempts");
  });
});

describe("delivery settings", () => {
  const settings = {
    notifyEmail: "team@example.test",
    whatsapp: "201001234567",
  };

  it("emails new messages to the chosen address", async () => {
    await submit(message).expect(201);
    expect(sent).toHaveLength(0);

    const saved = await as(techno).patch("/settings", settings).expect(200);
    expect(saved.body).toEqual({ ...settings, canSendEmail: true });
    await submit(message).expect(201);
    expect(sent).toEqual([{ to: settings.notifyEmail, name: message.name }]);
  });

  it("keeps the message when the email fails", async () => {
    mailFails = true;
    await as(techno).patch("/settings", settings).expect(200);
    const name = `Kept ${randomUUID()}`;
    await submit({ ...message, name }).expect(201);
    const { rows } = await db.query(
      "SELECT 1 FROM website_messages WHERE name = $1",
      [name],
    );
    expect(rows).toHaveLength(1);
  });

  it("shows the public the WhatsApp number but not the email", async () => {
    await as(techno).patch("/settings", settings).expect(200);
    const { body } = await request(app()).get("/api/v1/website").expect(200);
    expect(body.whatsapp).toBe(settings.whatsapp);
    expect(JSON.stringify(body)).not.toContain(settings.notifyEmail);
  });

  it("refuses a local or malformed WhatsApp number", async () => {
    for (const whatsapp of ["01001234567", "+201001234567", "12"]) {
      await as(techno)
        .patch("/settings", { ...settings, whatsapp })
        .expect(400);
    }
  });
});

describe("content", () => {
  const publicContent = async () =>
    (await request(app()).get("/api/v1/website").expect(200)).body.content;

  it("saves an edit and brings the original back", async () => {
    const key = "hero.ar.headline";
    await as(techno)
      .patch("/content", { [key]: "جديد" })
      .expect(200);
    expect(await publicContent()).toMatchObject({ [key]: "جديد" });
    await as(techno)
      .patch("/content", { [key]: null })
      .expect(200);
    expect(await publicContent()).not.toHaveProperty([key]);
  });

  it("lists the website's fields with full image addresses", async () => {
    const { body } = await as(techno).get("/content").expect(200);
    expect(body.fields).toEqual([
      fields[0],
      { ...fields[1], ar: `${websiteUrl}/a.jpg`, en: `${websiteUrl}/a.jpg` },
    ]);
  });

  it("says so when the website cannot be reached", async () => {
    const answer = await request(newApp())
      .get("/api/v1/website/content")
      .set(bearer(techno))
      .expect(502);
    expect(answer.body.error.code).toBe("website_unreachable");
  });

  it("refuses a malformed path or an empty text", async () => {
    await as(techno).patch("/content", { "__proto__.x": "a" }).expect(400);
    await as(techno).patch("/content", { "hero.ar.headline": " " }).expect(400);
  });

  const upload = (data: Buffer, type: string) =>
    request(app())
      .post("/api/v1/website/images")
      .set(bearer(techno))
      .set("Content-Type", type)
      .send(data);

  it("stores an image the public can open", async () => {
    const { body } = await upload(png, "image/png").expect(201);
    const image = await request(app()).get(body.url).expect(200);
    expect(image.headers["content-type"]).toBe("image/png");
    expect(image.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(image.body).toEqual(png);
  });

  it("refuses files that only claim to be images", async () => {
    const svg = Buffer.from("<svg onload='alert(1)'/>");
    for (const type of ["image/png", "image/svg+xml", "text/plain"]) {
      const { body } = await upload(svg, type).expect(400);
      expect(body.error.code).toBe("invalid_image");
    }
    await upload(Buffer.alloc(5 * 1024 * 1024 + 1), "image/png").expect(413);
  });
});

describe("screen offers", () => {
  const screenOffers = {
    downPaymentPercent: 20,
    months: 48,
    plans: [
      {
        nameAr: "بنك",
        nameEn: "Bank",
        termsAr: "قسط",
        termsEn: "EGP",
        annualRatePercent: 12.5,
      },
    ],
    offer: null,
  };
  const save = (token: string, body: object) =>
    request(app()).patch("/api/v1/dealership").set(bearer(token)).send(body);

  it("reach the dealership's own screens only", async () => {
    const other = await createDealership();
    const read = async (admin: string, branchId: string) => {
      const device = await pairDevice(newApp(), admin, branchId);
      const { body } = await request(app())
        .get("/api/v1/dealership")
        .set(bearer(device.token));
      return body.screenOffers;
    };
    await save(dealer.admin.token, { screenOffers }).expect(200);
    expect(await read(dealer.admin.token, dealer.branchId)).toEqual(
      screenOffers,
    );
    expect(await read(other.admin.token, other.branchId)).toBeNull();
  });

  it("refuses half-filled plans and impossible figures", async () => {
    const plan = { ...screenOffers.plans[0], termsEn: "" };
    for (const change of [
      { plans: [plan] },
      { downPaymentPercent: 101 },
      { months: 0 },
      { plans: Array(4).fill(screenOffers.plans[0]) },
    ]) {
      await save(dealer.admin.token, {
        screenOffers: { ...screenOffers, ...change },
      }).expect(400);
    }
  });
});

it("rejects a token for a user that does not exist", async () => {
  await as(signAccessToken(randomUUID(), secret)).get("/messages").expect(401);
});
