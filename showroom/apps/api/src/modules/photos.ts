import { maxVehiclePhotos } from "@showroom/shared";
import { raw, Router } from "express";
import { z } from "zod";
import { transaction, type Db, type Queryable } from "../lib/db.ts";
import { ApiError, forbidden, notFound } from "../lib/errors.ts";
import { imageType, maxImageBytes } from "../lib/image.ts";
import { actorOf, allow, staff, type Actor } from "../middleware/auth.ts";

/**
 * Admins change the photos of any car; reception and sales only of the cars in
 * their own branch, which they can stand next to.
 */
async function lockCar(db: Queryable, actor: Actor, id: string) {
  const { rows } = await db.query<{ branchId: string }>(
    `SELECT branch_id AS "branchId" FROM vehicles
      WHERE id = $1 AND dealership_id = $2 FOR UPDATE`,
    [id, actor.dealershipId],
  );
  if (!rows[0]) throw notFound("Car");
  if (
    actor.kind === "user" &&
    actor.role !== "admin" &&
    rows[0].branchId !== actor.branchId
  ) {
    throw forbidden();
  }
}

/** Mounted under /vehicles/:id/photos. */
export function vehiclePhotoRoutes(db: Db) {
  const router = Router({ mergeParams: true });
  router.use(allow(...staff));

  router.post(
    "/",
    raw({ type: "image/*", limit: maxImageBytes }),
    async (req, res) => {
      const vehicleId = z.uuid().parse((req.params as { id: string }).id);
      const data: unknown = req.body;
      const mime = Buffer.isBuffer(data) ? imageType(data) : null;
      const id = await transaction(db, async (client) => {
        // The lock also keeps two uploads from passing the limit together.
        await lockCar(client, actorOf(req), vehicleId);
        if (!mime) {
          throw new ApiError(400, "invalid_image", "Use a PNG, JPEG or WebP");
        }
        const { rows } = await client.query<{ id: string }>(
          `INSERT INTO vehicle_photos (vehicle_id, mime, data)
           SELECT $1, $2, $3
            WHERE (SELECT count(*) FROM vehicle_photos WHERE vehicle_id = $1) < $4
           RETURNING id`,
          [vehicleId, mime, data, maxVehiclePhotos],
        );
        if (!rows[0]) {
          throw new ApiError(
            409,
            "too_many_photos",
            `A car has at most ${maxVehiclePhotos} photos`,
          );
        }
        return rows[0].id;
      });
      res.status(201).json({ id });
    },
  );

  router.delete("/:photoId", async (req, res) => {
    const params = req.params as { id: string; photoId: string };
    const vehicleId = z.uuid().parse(params.id);
    const photoId = z.uuid().parse(params.photoId);
    await transaction(db, async (client) => {
      await lockCar(client, actorOf(req), vehicleId);
      const { rowCount } = await client.query(
        "DELETE FROM vehicle_photos WHERE id = $1 AND vehicle_id = $2",
        [photoId, vehicleId],
      );
      if (!rowCount) throw notFound("Photo");
    });
    res.status(204).end();
  });

  return router;
}

/** Public: screens show photos with a plain <img>, as they do logos. */
export function photoRoutes(db: Db) {
  const router = Router();
  router.get("/:id", async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    const { rows } = await db.query<{ mime: string; data: Buffer }>(
      "SELECT mime, data FROM vehicle_photos WHERE id = $1",
      [id],
    );
    if (!rows[0]) throw notFound("Image");
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    res.type(rows[0].mime).send(rows[0].data);
  });
  return router;
}
