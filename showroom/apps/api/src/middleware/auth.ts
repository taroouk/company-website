import type { Role } from "@showroom/shared";
import type { Request, RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { hashToken } from "../lib/crypto.ts";
import type { Db } from "../lib/db.ts";
import { forbidden, unauthorized } from "../lib/errors.ts";

export type Actor =
  | {
      kind: "user";
      id: string;
      dealershipId: string;
      branchId: string | null;
      role: Role;
      isPlatform: boolean;
    }
  | { kind: "device"; id: string; dealershipId: string; branchId: string };

declare module "express-serve-static-core" {
  interface Request {
    actor?: Actor;
  }
}

export const deviceTokenPrefix = "dev_";
const accessTokenTtlSec = 15 * 60;

export const signAccessToken = (userId: string, secret: string, version = 0) =>
  jwt.sign({ v: version }, secret, {
    subject: userId,
    expiresIn: accessTokenTtlSec,
    algorithm: "HS256",
  });

function readToken(token: string, secret: string) {
  try {
    const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
    if (typeof payload === "object" && typeof payload.sub === "string") {
      return { id: payload.sub, version: Number(payload.v ?? 0) };
    }
  } catch {
    // Expired, malformed and forged tokens all get the same answer.
  }
  throw unauthorized();
}

/**
 * Role and active state are read from the database on every request, so
 * deactivating or demoting someone takes effect immediately.
 */
export function authenticate(db: Db, jwtSecret: string): RequestHandler {
  return async (req, _res, next) => {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
    if (!token) throw unauthorized();

    if (token.startsWith(deviceTokenPrefix)) {
      const { rows } = await db.query(
        `SELECT d.id, d.dealership_id AS "dealershipId", d.branch_id AS "branchId"
           FROM devices d JOIN branches b ON b.id = d.branch_id
           JOIN dealerships s ON s.id = d.dealership_id AND s.status = 'active'
          WHERE d.token_hash = $1 AND d.is_active AND b.is_active`,
        [hashToken(token)],
      );
      if (!rows[0]) throw unauthorized();
      req.actor = { kind: "device", ...rows[0] };
    } else {
      const { id, version } = readToken(token, jwtSecret);
      const { rows } = await db.query(
        `SELECT u.id, u.dealership_id AS "dealershipId", u.branch_id AS "branchId",
                u.role, d.is_platform AS "isPlatform"
           FROM users u JOIN dealerships d ON d.id = u.dealership_id
          WHERE u.id = $1 AND u.session_version = $2
            AND u.is_active AND d.status = 'active'`,
        [id, version],
      );
      if (!rows[0]) throw unauthorized();
      req.actor = { kind: "user", ...rows[0] };
    }
    next();
  };
}

export function allow(...allowed: (Role | "device")[]): RequestHandler {
  return (req, _res, next) => {
    const actor = actorOf(req);
    const role = actor.kind === "device" ? "device" : actor.role;
    if (!allowed.includes(role)) throw forbidden();
    next();
  };
}

/** Techno's own admins only; a dealership's admin is refused. */
export const platformAdmin: RequestHandler = (req, _res, next) => {
  const actor = actorOf(req);
  if (actor.kind !== "user" || actor.role !== "admin" || !actor.isPlatform) {
    throw forbidden();
  }
  next();
};

/** Techno's admins and employees. */
export const platformTeam: RequestHandler = (req, _res, next) => {
  const actor = actorOf(req);
  if (
    actor.kind !== "user" ||
    !actor.isPlatform ||
    (actor.role !== "admin" && actor.role !== "support")
  ) {
    throw forbidden();
  }
  next();
};

/** A dealership's own people. */
export const staff = ["admin", "reception", "sales"] as const;

export function actorOf(req: Request): Actor {
  if (!req.actor) throw unauthorized();
  return req.actor;
}
