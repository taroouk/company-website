import { existsSync } from "node:fs";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";

/** A real PostgreSQL server from npm, so nothing has to be installed. */
export async function startPostgres(options: {
  dataDir: string;
  port: number;
  persistent: boolean;
}) {
  const server = new EmbeddedPostgres({
    databaseDir: options.dataDir,
    port: options.port,
    persistent: options.persistent,
    user: "postgres",
    password: "postgres",
    // UTF-8 for Arabic, independent of the machine's locale.
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    postgresFlags: ["-c", "listen_addresses=127.0.0.1"],
    onLog: () => {},
    onError: (message) => {
      if (message) console.error(message);
    },
  });
  const isNew = !existsSync(join(options.dataDir, "PG_VERSION"));
  if (isNew) await server.initialise();
  await server.start();
  if (isNew) await server.createDatabase("showroom");
  return {
    url: `postgres://postgres:postgres@127.0.0.1:${options.port}/showroom`,
    stop: () => server.stop(),
  };
}
