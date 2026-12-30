import type { ApiErrorBody, Session } from "@showroom/shared";

export class RequestError extends Error {
  constructor(
    readonly code: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(code);
  }
}

// Kept in memory only; the httpOnly refresh cookie restores it after a reload.
let accessToken: string | null = null;
let refreshing: Promise<Session | null> | null = null;
let onSignedOut = () => {};

export const setAccessToken = (token: string | null) => {
  accessToken = token;
};
export const setSignedOutHandler = (handler: () => void) => {
  onSignedOut = handler;
};

async function send(
  method: string,
  path: string,
  body: unknown,
  token: string | null,
): Promise<Response> {
  try {
    return await fetch(`/api/v1${path}`, {
      method,
      headers: {
        ...(body !== undefined && {
          "Content-Type": body instanceof File ? body.type : "application/json",
        }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body:
        body === undefined || body instanceof File
          ? body
          : JSON.stringify(body),
    });
  } catch {
    throw new RequestError("network");
  }
}

async function read<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) return body as T;
  const error = (body as ApiErrorBody | null)?.error;
  throw new RequestError(error?.code ?? "internal", error?.fields);
}

/** Resolves to null when signed out; throws when the server is unreachable. */
export function refreshSession(): Promise<Session | null> {
  refreshing ??= (async () => {
    const res = await send("POST", "/auth/refresh", undefined, null);
    if (res.status === 401) return null;
    const session = await read<Session>(res);
    accessToken = session.accessToken;
    return session;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function api<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<T> {
  let res = await send(method, path, body, accessToken);
  if (res.status === 401 && accessToken) {
    if (await refreshSession()) {
      res = await send(method, path, body, accessToken);
    } else {
      accessToken = null;
      onSignedOut();
    }
  }
  return read<T>(res);
}

export const deviceApi = async <T>(
  method: "GET" | "POST",
  path: string,
  token: string | null,
  body?: unknown,
) => read<T>(await send(method, path, body, token));

/** The open stream of changes, signed in like any request. */
export async function openEvents(signal: AbortSignal, deviceToken?: string) {
  const open = () =>
    fetch("/api/v1/events", {
      signal,
      headers: { Authorization: `Bearer ${deviceToken ?? accessToken}` },
    });
  const res = await open();
  if (res.status !== 401 || deviceToken) return res;
  return (await refreshSession()) ? open() : res;
}
