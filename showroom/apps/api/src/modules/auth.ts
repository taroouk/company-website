import { randomUUID } from "node:crypto";
import {
  loginSchema,
  signupSchema,
  type DealershipStatus,
  type Session,
  type User,
} from "@showroom/shared";
import {
  Router,
  type CookieOptions,
  type RequestHandler,
  type Response,
} from "express";
import { rateLimit } from "express-rate-limit";
import type { Config } from "../config.ts";
import { createDealership } from "../lib/accounts.ts";
import {
  hashPassword,
  hashToken,
  randomToken,
  verifyPassword,
} from "../lib/crypto.ts";
import { transaction, type Db, type Queryable } from "../lib/db.ts";
import { ApiError, unauthorized } from "../lib/errors.ts";
import { actorOf, allow, signAccessToken, staff } from "../middleware/auth.ts";
import { findUser, userColumns } from "./users.ts";

const cookieName = "refresh_token";
const refreshTtlMs = 7 * 24 * 60 * 60 * 1000;
// Two tabs, or a reload during a refresh, may present the same token twice.
const reuseGraceMs = 10_000;

async function issueRefreshToken(
  db: Queryable,
  userId: string,
  familyId: string,
): Promise<string> {
  const token = randomToken();
  await db.query(
    `INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, familyId, hashToken(token), new Date(Date.now() + refreshTtlMs)],
  );
  return token;
}

export function authRoutes(
  db: Db,
  config: Config,
  authenticated: RequestHandler,
) {
  const router = Router();
  const cookie: CookieOptions = {
    httpOnly: true,
    secure: config.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/v1/auth",
  };
  // Compared against when the email is unknown, so timing reveals nothing.
  const decoyHash = hashPassword(randomToken());

  const sendSession = async (
    res: Response,
    user: User,
    refreshToken: string,
  ) => {
    const { rows } = await db.query<{ version: number }>(
      "SELECT session_version AS version FROM users WHERE id = $1",
      [user.id],
    );
    res.cookie(cookieName, refreshToken, { ...cookie, maxAge: refreshTtlMs });
    const session: Session = {
      accessToken: signAccessToken(
        user.id,
        config.JWT_SECRET,
        rows[0]!.version,
      ),
      user,
    };
    res.json(session);
  };

  const loginLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: () => {
      throw new ApiError(429, "too_many_attempts", "Try again in 15 minutes");
    },
  });

  const signupLimit = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: () => {
      throw new ApiError(429, "too_many_attempts", "Try again later");
    },
  });

  // The account cannot be used until Techno approves it.
  router.post("/signup", signupLimit, async (req, res) => {
    await createDealership(db, signupSchema.parse(req.body), "pending");
    res.status(201).json({});
  });

  router.post("/login", loginLimit, async (req, res) => {
    const input = loginSchema.parse(req.body);
    const { rows } = await db.query<
      User & { passwordHash: string; dealershipStatus: DealershipStatus }
    >(
      `SELECT ${userColumns}, password_hash AS "passwordHash",
         (SELECT status FROM dealerships
           WHERE dealerships.id = users.dealership_id) AS "dealershipStatus"
         FROM users WHERE email = $1 AND is_active`,
      [input.email],
    );
    const found = rows[0];
    const valid = await verifyPassword(
      input.password,
      found?.passwordHash ?? (await decoyHash),
    );
    if (!found || !valid) {
      throw new ApiError(
        401,
        "invalid_credentials",
        "Email or password is incorrect",
      );
    }
    const { passwordHash, dealershipStatus, ...user } = found;
    // Said only after the password proved right, so it reveals nothing.
    if (dealershipStatus !== "active") {
      throw new ApiError(
        403,
        `account_${dealershipStatus}`,
        "This dealership account is not active",
      );
    }
    await sendSession(
      res,
      user,
      await issueRefreshToken(db, user.id, randomUUID()),
    );
  });

  router.post("/refresh", async (req, res) => {
    const presented: unknown = req.cookies[cookieName];
    if (typeof presented !== "string") throw unauthorized();

    // Resolves to null, rather than throwing, so a family revocation commits.
    const result = await transaction(db, async (client) => {
      const { rows } = await client.query<{
        id: string;
        userId: string;
        familyId: string;
        rotatedAt: Date | null;
      }>(
        `SELECT id, user_id AS "userId", family_id AS "familyId",
                rotated_at AS "rotatedAt"
           FROM refresh_tokens
          WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
          FOR UPDATE`,
        [hashToken(presented)],
      );
      const token = rows[0];
      if (!token) return null;

      if (
        token.rotatedAt &&
        Date.now() - token.rotatedAt.getTime() > reuseGraceMs
      ) {
        // An old token came back: treat the session as stolen.
        await client.query(
          "UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL",
          [token.familyId],
        );
        return null;
      }

      const user = await findUser(client, token.userId);
      const open = await client.query(
        `SELECT 1 FROM users u JOIN dealerships d ON d.id = u.dealership_id
          WHERE u.id = $1 AND d.status = 'active'`,
        [token.userId],
      );
      if (!user?.isActive || !open.rowCount) return null;
      await client.query(
        "UPDATE refresh_tokens SET rotated_at = coalesce(rotated_at, now()) WHERE id = $1",
        [token.id],
      );
      return {
        user,
        refreshToken: await issueRefreshToken(client, user.id, token.familyId),
      };
    });

    if (!result) {
      res.clearCookie(cookieName, cookie);
      throw unauthorized();
    }
    await sendSession(res, result.user, result.refreshToken);
  });

  // Works from the cookie alone, so signing out succeeds even after the
  // access token has expired.
  router.post("/logout", async (req, res) => {
    const presented: unknown = req.cookies[cookieName];
    if (typeof presented === "string") {
      await db.query(
        `UPDATE refresh_tokens SET revoked_at = now()
          WHERE revoked_at IS NULL AND family_id =
            (SELECT family_id FROM refresh_tokens WHERE token_hash = $1)`,
        [hashToken(presented)],
      );
    }
    res.clearCookie(cookieName, cookie).status(204).end();
  });

  router.get(
    "/me",
    authenticated,
    allow(...staff, "support"),
    async (req, res) => {
      res.json(await findUser(db, actorOf(req).id));
    },
  );

  return router;
}
