import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { createPool } from "./lib/db.ts";

const config = loadConfig();
const db = createPool(config.DATABASE_URL);
db.on("error", (error) => console.error("Idle database connection:", error));

const app = createApp(db, config);
const server = app.listen(config.PORT, config.HOST, (error) => {
  if (error) throw error;
  console.log(`API listening on http://localhost:${config.PORT}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close(() => void db.end());
    (app.locals.closeEvents as () => void)();
    server.closeIdleConnections();
  });
}
