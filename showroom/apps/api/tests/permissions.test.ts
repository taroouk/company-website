import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { bearer, createDealership, newApp, pairDevice } from "./helpers.ts";

const app = newApp();
const missing = "00000000-0000-4000-8000-000000000000";
type Caller = "admin" | "reception" | "sales" | "device";
const everyone: Caller[] = ["admin", "reception", "sales", "device"];
const tokens = {} as Record<Caller, string>;

// Bodies are deliberately invalid or empty: an allowed caller gets past the
// role check to a non-403 answer, without the test changing any data.
const routes: [method: string, path: string, allowed: Caller[]][] = [
  ["get", "/auth/me", ["admin", "reception", "sales"]],
  ["get", "/dealership", everyone],
  ["patch", "/dealership", ["admin"]],
  ["get", "/branches", everyone],
  ["post", "/branches", ["admin"]],
  ["patch", `/branches/${missing}`, ["admin"]],
  ["get", "/users", ["admin"]],
  ["post", "/users", ["admin"]],
  ["delete", `/branches/${missing}`, ["admin"]],
  ["patch", `/users/${missing}`, ["admin"]],
  ["delete", `/users/${missing}`, ["admin"]],
  ["patch", "/users/me/availability", ["sales"]],
  ["get", "/devices", ["admin"]],
  ["post", "/devices", ["admin"]],
  ["patch", `/devices/${missing}`, ["admin"]],
  ["post", `/devices/${missing}/pairing-code`, ["admin"]],
  ["post", `/devices/${missing}/cancel-code`, ["admin"]],
  ["post", `/devices/${missing}/unpair`, ["admin"]],
  ["get", "/catalog/colors", everyone],
  ["get", "/catalog/trims", everyone],
  ["post", "/catalog/trims", ["admin"]],
  ["patch", `/catalog/trims/${missing}`, ["admin"]],
  ["get", "/inventory/summary", everyone],
  ["get", "/inventory/catalogue", everyone],
  ["post", "/leads", ["admin", "reception", "device"]],
  ["get", "/leads", ["admin", "reception", "sales"]],
  ["get", "/leads/salespeople", ["admin", "reception"]],
  ["patch", `/leads/${missing}`, ["admin", "reception", "sales"]],
  ["post", `/leads/${missing}/claim`, ["admin", "reception", "sales"]],
  ["get", "/dealership/setup", ["admin"]],
  ["post", "/dealership/logo", ["admin"]],
  ["post", "/vehicles/import", ["admin"]],
  // A dealership's own admin is not Techno.
  ["get", "/platform/overview", []],
  ["get", "/platform/dealerships", []],
  ["post", "/platform/dealerships", []],
  ["patch", `/platform/dealerships/${missing}`, []],
  ["get", `/platform/dealerships/${missing}/users`, []],
  ["post", `/platform/dealerships/${missing}/users/${missing}/password`, []],
  ["get", "/vehicles", ["admin", "reception", "sales"]],
  ["get", `/vehicles/${missing}`, ["admin", "reception", "sales"]],
  ["get", `/vehicles/${missing}/history`, ["admin", "reception", "sales"]],
  ["post", "/vehicles", ["admin"]],
  ["patch", `/vehicles/${missing}`, ["admin"]],
  ["get", "/devices/me", ["device"]],
  ["post", "/devices/me/heartbeat", ["device"]],
];

beforeAll(async () => {
  const dealer = await createDealership();
  tokens.admin = dealer.admin.token;
  tokens.reception = dealer.reception.token;
  tokens.sales = dealer.sales.token;
  const device = await pairDevice(app, dealer.admin.token, dealer.branchId);
  tokens.device = device.token;
});

const send = (method: string, path: string) =>
  request(app)[method as "get" | "post" | "patch"](`/api/v1${path}`);

describe.each(routes)("%s %s", (method, path, allowed) => {
  it("rejects anonymous callers", async () => {
    expect((await send(method, path)).status).toBe(401);
  });

  it.each(everyone)("applies the role rule to %s", async (caller) => {
    const { status } = await send(method, path).set(bearer(tokens[caller]));
    if (allowed.includes(caller)) {
      expect([200, 204, 400, 404]).toContain(status);
    } else {
      expect(status).toBe(403);
    }
  });
});
