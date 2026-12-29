import type { ApiErrorBody } from "@showroom/shared";
import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { ApiError } from "../lib/errors.ts";

function toApiError(error: unknown): ApiError | null {
  if (error instanceof ApiError) return error;
  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) {
      fields[issue.path.join(".") || "_"] ??= issue.message;
    }
    return new ApiError(400, "validation", "Some fields are invalid", fields);
  }
  const { code, constraint, status } = error as {
    code?: string;
    constraint?: string;
    status?: number;
  };
  if (code === "23505") {
    return new ApiError(409, "already_exists", "This value is already used");
  }
  if (code === "23503") {
    return new ApiError(
      400,
      "invalid_reference",
      "A linked record was not found",
    );
  }
  // Text PostgreSQL cannot store, such as a NUL character (22P05 in jsonb).
  if (code === "22021" || code === "22P05") {
    return new ApiError(400, "validation", "Some fields are invalid");
  }
  if (code === "23514" && constraint === "users_branch_required") {
    return new ApiError(400, "validation", "Some fields are invalid", {
      branchId: "Reception and sales users need a branch",
    });
  }
  // Body parser: malformed JSON, oversized body.
  if (status && status >= 400 && status < 500) {
    return new ApiError(status, "bad_request", "The request is not valid");
  }
  return null;
}

export const handleErrors: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const known = toApiError(error);
  if (!known) console.error(error);
  const { status, code, message, fields } =
    known ?? new ApiError(500, "internal", "Something went wrong");
  const body: ApiErrorBody = { error: { code, message, fields } };
  res.status(status).json(body);
};
