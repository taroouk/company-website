import request from "supertest";
import { expect, it } from "vitest";
import { bearer, createDealership, newApp } from "./helpers.ts";

const app = newApp();
type Dealer = Awaited<ReturnType<typeof createDealership>>;

let serial = 0;
const nextVin = () => `TEST${String(++serial).padStart(13, "0")}`;

const call = (
  dealer: Dealer,
  method: "get" | "post" | "patch",
  path: string,
  body?: object,
) => {
  const url = `/api/v1${path}`;
  const req = request(app)[method](url);
  return req.set(bearer(dealer.admin.token)).send(body);
};

const trimInput = {
  make: "BMW",
  model: "X5",
  name: "xDrive40i",
  year: 2024,
  category: "suv",
  engine: null,
  transmission: null,
  horsepower: null,
  topSpeedKmh: null,
  warrantyYears: null,
  warrantyKm: null,
};

async function addTrim(dealer: Dealer, changes = {}): Promise<string> {
  const res = await call(dealer, "post", "/catalog/trims", {
    ...trimInput,
    ...changes,
  }).expect(201);
  return res.body.id;
}

const vehicleInput = (dealer: Dealer, trimId: string, changes = {}) => ({
  trimId,
  branchId: dealer.branchId,
  vin: nextVin(),
  exteriorColorId: 1,
  interiorColorId: 2,
  mileageKm: 0,
  condition: "new",
  isCertified: false,
  cashPrice: 4_600_000.5,
  installmentPrice: null,
  status: "available",
  ...changes,
});

const addVehicle = async (dealer: Dealer, trimId: string, changes = {}) =>
  (
    await call(
      dealer,
      "post",
      "/vehicles",
      vehicleInput(dealer, trimId, changes),
    ).expect(201)
  ).body;

it("stores a car as entered and refuses a repeated VIN", async () => {
  const dealer = await createDealership();
  const trimId = await addTrim(dealer);
  const input = vehicleInput(dealer, trimId, { installmentPrice: 5_000_000 });
  const { body } = await call(dealer, "post", "/vehicles", {
    ...input,
    vin: ` ${input.vin.toLowerCase()} `,
  }).expect(201);
  expect(body).toMatchObject({ ...input, make: "BMW", trimName: "xDrive40i" });

  const repeat = await call(dealer, "post", "/vehicles", input).expect(409);
  expect(repeat.body.error.code).toBe("already_exists");
  // Another dealership may hold the same VIN.
  const other = await createDealership();
  await addVehicle(other, await addTrim(other), { vin: input.vin });
});

it("rejects invalid cars and repeated models", async () => {
  const dealer = await createDealership();
  const trimId = await addTrim(dealer);
  for (const [field, value] of [
    ["vin", "TOO-SHORT"],
    ["vin", "TESTO000000000001"],
    ["cashPrice", 0],
    ["mileageKm", -1],
    ["status", "lost"],
  ] as const) {
    const res = await call(
      dealer,
      "post",
      "/vehicles",
      vehicleInput(dealer, trimId, { [field]: value }),
    ).expect(400);
    expect(res.body.error.fields).toHaveProperty(field);
  }
  await call(
    dealer,
    "post",
    "/vehicles",
    vehicleInput(dealer, trimId, { exteriorColorId: 999 }),
  ).expect(400);
  await call(dealer, "post", "/catalog/trims", {
    ...trimInput,
    make: "bmw",
  }).expect(409);
});

it("records who changed a car's status, and only real changes", async () => {
  const dealer = await createDealership();
  const { id } = await addVehicle(dealer, await addTrim(dealer));
  const path = `/vehicles/${id}`;
  await call(dealer, "patch", path, { status: "reserved" }).expect(200);
  await call(dealer, "patch", path, { status: "reserved" }).expect(200);
  await call(dealer, "patch", path, { cashPrice: 1000 }).expect(200);

  const { body } = await call(dealer, "get", `${path}/history`).expect(200);
  expect(
    body.map((h: { fromStatus: string; toStatus: string }) => [
      h.fromStatus,
      h.toStatus,
    ]),
  ).toEqual([
    ["available", "reserved"],
    [null, "available"],
  ]);
  expect(body[0].changedBy).toBe("admin");
});

it("filters cars and counts only unsold ones", async () => {
  const dealer = await createDealership();
  const suv = await addTrim(dealer);
  const ev = await addTrim(dealer, { model: "iX", category: "ev" });
  await addVehicle(dealer, suv);
  await addVehicle(dealer, suv, { status: "sold" });
  const used = await addVehicle(dealer, ev, { condition: "used" });

  const total = async (query: string) =>
    (await call(dealer, "get", `/vehicles?${query}`).expect(200)).body.total;
  expect(await total("")).toBe(3);
  expect(await total("q=bmw%20x5")).toBe(2);
  expect(await total(`q=${used.vin.toLowerCase()}`)).toBe(1);
  expect(await total("q=%25")).toBe(0);
  expect(await total("category=ev&condition=used")).toBe(1);
  expect(await total(`status=sold&branchId=${dealer.branchId}`)).toBe(1);
  await call(dealer, "get", "/vehicles?status=lost").expect(400);

  const summary = await call(dealer, "get", "/inventory/summary").expect(200);
  expect(summary.body).toMatchObject({
    total: 2,
    byBranch: [{ id: dealer.branchId, count: 2 }],
    byCategory: { suv: 1, sedan: 0, luxury: 0, ev: 1 },
  });
});

it("keeps each dealership's inventory separate", async () => {
  const [a, b] = [await createDealership(), await createDealership()];
  const trimOfB = await addTrim(b);
  const carOfB = await addVehicle(b, trimOfB);

  expect((await call(a, "get", "/vehicles")).body.total).toBe(0);
  expect((await call(a, "get", "/catalog/trims")).body).toEqual([]);
  expect((await call(a, "get", "/inventory/summary")).body.total).toBe(0);
  await call(a, "get", `/vehicles/${carOfB.id}`).expect(404);
  await call(a, "get", `/vehicles/${carOfB.id}/history`).expect(404);
  await call(a, "patch", `/vehicles/${carOfB.id}`, {
    status: "sold",
  }).expect(404);
  await call(a, "patch", `/catalog/trims/${trimOfB}`, {
    make: "Taken",
  }).expect(404);

  const trimOfA = await addTrim(a);
  await call(a, "post", "/vehicles", vehicleInput(a, trimOfB)).expect(400);
  await call(
    a,
    "post",
    "/vehicles",
    vehicleInput(a, trimOfA, { branchId: b.branchId }),
  ).expect(400);
});

it("shows customers available cars only, grouped and without VINs", async () => {
  const dealer = await createDealership();
  const trimId = await addTrim(dealer);
  await addVehicle(dealer, trimId, { cashPrice: 5_000_000 });
  await addVehicle(dealer, trimId, {
    cashPrice: 4_000_000,
    installmentPrice: 4_500_000,
    exteriorColorId: 7,
  });
  await addVehicle(dealer, trimId, { cashPrice: 1, status: "reserved" });
  await addVehicle(dealer, trimId, { cashPrice: 3_000_000, condition: "used" });

  const { body } = await call(dealer, "get", "/inventory/catalogue").expect(
    200,
  );
  expect(body).toHaveLength(2);
  expect(body[0]).toMatchObject({
    trimId,
    condition: "new",
    priceFrom: 4_000_000,
    financePriceFrom: 4_500_000,
    colorIds: [1, 7],
    branches: { [dealer.branchId]: 2 },
    isSample: true,
  });
  expect(JSON.stringify(body)).not.toContain("TEST0");

  const summary = await call(dealer, "get", "/inventory/summary").expect(200);
  expect(summary.body).toMatchObject({
    colors: ["#B91C1C", "#FFFFFF"],
    hasSamples: true,
  });
  const other = await createDealership();
  expect((await call(other, "get", "/inventory/catalogue")).body).toEqual([]);
});
