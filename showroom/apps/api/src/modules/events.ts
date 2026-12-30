import { Router, type RequestHandler, type Response } from "express";
import { actorOf, type Actor } from "../middleware/auth.ts";

// A stream is authorised once, so it is closed now and then and the page has
// to sign in to it again.
const lifetimeMs = 10 * 60_000;
// Proxies drop a connection that says nothing.
const keepAliveMs = 25_000;
// Requests that change nothing anyone else has on their page.
const quiet = /^\/(auth(?!\/signup)|devices\/me\/heartbeat)/;

/**
 * Tells open pages that something changed, so they load it again. A message
 * holds only the kind of thing and who did it: what changed is read through the
 * usual endpoints, which decide who may see it.
 *
 * The open pages are held in memory, so this needs the API to run as one
 * process.
 */
export function createEvents() {
  const streams = new Map<Response, Actor>();

  const publish = (by: Actor | undefined, resource: string) => {
    const message = `data: ${JSON.stringify({ resource, by: by?.id ?? null })}\n\n`;
    for (const [res, to] of streams) {
      // Without a sender (a sign-up, a website message, a screen pairing) the
      // showroom is not known, so everyone looks again. So does everyone when
      // Techno changes a showroom.
      const theirs =
        !by ||
        to.dealershipId === by.dealershipId ||
        (to.kind === "user" && to.isPlatform) ||
        (by.kind === "user" && by.isPlatform);
      if (theirs) res.write(message);
    }
  };

  /** Announces every request that changed something. */
  const watch: RequestHandler = (req, res, next) => {
    const path = req.path;
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !quiet.test(path)) {
      res.on("finish", () => {
        if (res.statusCode < 400) publish(req.actor, path.split("/")[1]!);
      });
    }
    next();
  };

  const routes = Router();
  routes.get("/", (req, res) => {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      // Or nginx holds messages back until it has many of them.
      "X-Accel-Buffering": "no",
    });
    res.write(": connected\n\n");
    streams.set(res, actorOf(req));
    const beat = setInterval(() => res.write(": beat\n\n"), keepAliveMs);
    const end = setTimeout(() => res.end(), lifetimeMs);
    res.on("close", () => {
      clearInterval(beat);
      clearTimeout(end);
      streams.delete(res);
    });
  });

  /** For shutting down: the server waits for open connections. */
  const close = () => {
    for (const res of streams.keys()) res.end();
  };

  return { watch, routes, close };
}
