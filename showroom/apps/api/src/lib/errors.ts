export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const unauthorized = (message = "Sign in required") =>
  new ApiError(401, "unauthorized", message);
export const forbidden = () =>
  new ApiError(403, "forbidden", "You do not have access to this");
export const notFound = (what: string) =>
  new ApiError(404, "not_found", `${what} not found`);
