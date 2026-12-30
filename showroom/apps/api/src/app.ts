import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import type { Config } from "./config.ts";
import type { Db } from "./lib/db.ts";
import { notFound } from "./lib/errors.ts";
import { createNotify } from "./lib/mail.ts";
import { authenticate } from "./middleware/auth.ts";
import { handleErrors } from "./middleware/errors.ts";
import { authRoutes } from "./modules/auth.ts";
import {
  branchRoutes,
  dealershipRoutes,
  logoRoutes,
} from "./modules/dealership.ts";
import { createEvents } from "./modules/events.ts";
import { deviceRoutes, pairingRoute } from "./modules/devices.ts";
import {
  catalogRoutes,
  inventoryRoutes,
  vehicleRoutes,
} from "./modules/inventory.ts";
import { importRoutes } from "./modules/import.ts";
import { leadRoutes } from "./modules/leads.ts";
import { photoRoutes, vehiclePhotoRoutes } from "./modules/photos.ts";
import { platformRoutes } from "./modules/platform.ts";
import { userRoutes } from "./modules/users.ts";
import { publicWebsiteRoutes, websiteRoutes } from "./modules/website.ts";

export function createApp(
  db: Db,
  config: Config,
  notify = createNotify(config),
) {
  const app = express();
  app.set("trust proxy", config.TRUST_PROXY);
  app.use(helmet());
  // A whole stock sheet is larger than any other request.
  app.use("/api/v1/vehicles/import", express.json({ limit: "1mb" }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  const api = express.Router();
  const authenticated = authenticate(db, config.JWT_SECRET);
  const events = createEvents();
  app.locals.closeEvents = events.close;
  // Before the routes; the sender is read once the response is out.
  api.use(events.watch);

  api.get("/health", async (_req, res) => {
    await db.query("SELECT 1");
    res.json({ status: "ok" });
  });
  api.use("/auth", authRoutes(db, config, authenticated));
  api.use("/devices", pairingRoute(db));
  api.use("/logos", logoRoutes(db));
  api.use("/photos", photoRoutes(db));
  api.use("/website", publicWebsiteRoutes(db, notify));

  // Everything registered below requires a signed-in user or paired device.
  api.use(authenticated);
  api.use("/events", events.routes);
  api.use("/dealership", dealershipRoutes(db));
  api.use("/branches", branchRoutes(db));
  api.use("/users", userRoutes(db));
  api.use("/devices", deviceRoutes(db));
  api.use("/catalog", catalogRoutes(db));
  api.use("/vehicles/import", importRoutes(db));
  api.use("/vehicles/:id/photos", vehiclePhotoRoutes(db));
  api.use("/vehicles", vehicleRoutes(db));
  api.use("/platform", platformRoutes(db));
  api.use("/inventory", inventoryRoutes(db));
  api.use("/leads", leadRoutes(db));
  api.use("/website", websiteRoutes(db, config.WEBSITE_URL, notify !== null));

  app.use("/api/v1", api);
  app.use(() => {
    throw notFound("Route");
  });
  app.use(handleErrors);
  return app;
}
