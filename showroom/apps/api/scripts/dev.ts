import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createPool } from "../src/lib/db.ts";
import { migrate } from "../src/migrate.ts";
import { startPostgres } from "./postgres.ts";
import { seedInventory } from "./sampleInventory.ts";
import { devPassword, seed, seedPlatform } from "./seed.ts";

const postgres = await startPostgres({
  dataDir: fileURLToPath(new URL("../../../.data/postgres", import.meta.url)),
  port: 54329,
  persistent: true,
});
await migrate(postgres.url);

const db = createPool(postgres.url);
if (await seed(db)) {
  console.log(`Seeded. Sign in: admin@showroom.test / ${devPassword}`);
}
if (await seedPlatform(db)) {
  console.log(`Added Techno. Sign in: techno@showroom.test / ${devPassword}`);
}
if (await seedInventory(db)) console.log("Added sample cars.");
await db.end();

const api = spawn("tsx", ["watch", "--clear-screen=false", "src/server.ts"], {
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_ENV: "development",
    DATABASE_URL: postgres.url,
    JWT_SECRET: "local-development-secret-not-for-production",
    // Other devices reach the API through the web server only.
    HOST: "127.0.0.1",
    PORT: "4100",
    WEBSITE_URL: process.env.WEBSITE_URL ?? "http://localhost:3100",
  },
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => api.kill(signal));
}
api.on("exit", async (code) => {
  await postgres.stop();
  process.exit(code ?? 0);
});
