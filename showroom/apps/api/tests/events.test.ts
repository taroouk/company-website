import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bearer, createDealership, newApp } from "./helpers.ts";

const app = newApp();
let base = "";
let server: ReturnType<typeof app.listen>;
beforeAll(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
});
afterAll(() => {
  (app.locals.closeEvents as () => void)();
  server.close();
});

async function listen(token: string) {
  const res = await fetch(`${base}/events`, { headers: bearer(token) });
  expect(res.status).toBe(200);
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let text = "";
  void (async () => {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      text += value;
    }
  })().catch(() => {});
  return {
    heard: () => text.split("\n").filter((line) => line.startsWith("data:")),
    stop: () => reader.cancel(),
  };
}

const addBranch = (token: string, body: object) =>
  fetch(`${base}/branches`, {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const settle = () => new Promise((done) => setTimeout(done, 150));

describe("live changes", () => {
  it("reach the same showroom only, without what changed", async () => {
    const dealer = await createDealership();
    const other = await createDealership();
    const mine = await listen(dealer.sales.token);
    const theirs = await listen(other.admin.token);

    await addBranch(dealer.admin.token, {}); // refused: nothing to announce
    const made = await addBranch(dealer.admin.token, {
      nameAr: "فرع المعادي",
      nameEn: "Maadi",
    });
    expect(made.status).toBe(201);
    await settle();

    expect(mine.heard()).toEqual([
      `data: {"resource":"branches","by":"${dealer.admin.id}"}`,
    ]);
    expect(theirs.heard()).toEqual([]);
    await mine.stop();
    await theirs.stop();
  });

  it("need a signed-in user or paired screen", async () => {
    expect((await fetch(`${base}/events`)).status).toBe(401);
  });
});
