export class ApiError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/** Registered by AuthProvider so any 401 on a normal API call clears the session. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

/** Auth endpoints whose 401s are handled by their own screens, not the global redirect. */
const LOCAL_401_PATHS = ["/auth/login", "/auth/me", "/auth/logout", "/auth/change-password"];

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  formData?: FormData;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Public calls (e.g. /public/pay) must never trigger the staff login redirect. */
  skipAuthRedirect?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  let body: BodyInit | undefined;

  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined && method !== "GET") {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  if (method !== "GET") {
    headers["X-Requested-With"] = "fetch";
  }
  if (options.headers) {
    Object.assign(headers, options.headers);
  }

  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method,
      headers,
      body,
      credentials: "include",
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Could not reach the server. Check your connection and try again.",
    );
  }

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const envelope = (data as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null)?.error;
    const error = new ApiError(
      res.status,
      envelope?.code ?? `HTTP_${res.status}`,
      envelope?.message ?? `Request failed (${res.status})`,
      envelope?.details,
    );
    if (
      res.status === 401 &&
      !options.skipAuthRedirect &&
      !LOCAL_401_PATHS.some((prefix) => path === prefix || path.startsWith(`${prefix}?`))
    ) {
      unauthorizedHandler?.();
    }
    throw error;
  }

  return data as T;
}

export function apiGet<T>(
  path: string,
  signal?: AbortSignal,
  options: { skipAuthRedirect?: boolean } = {},
): Promise<T> {
  return apiRequest<T>(path, {
    method: "GET",
    signal,
    skipAuthRedirect: options.skipAuthRedirect,
  });
}

export function apiPost<T>(
  path: string,
  body?: unknown,
  options: { headers?: Record<string, string>; skipAuthRedirect?: boolean } = {},
): Promise<T> {
  return apiRequest<T>(path, {
    method: "POST",
    body,
    headers: options.headers,
    skipAuthRedirect: options.skipAuthRedirect,
  });
}

export function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>(path, { method: "PATCH", body });
}

export function apiDelete<T = void>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: "DELETE" });
}

function errorFromEnvelope(
  status: number,
  data: unknown,
  fallbackMessage: string,
): ApiError {
  const envelope = (data as { error?: { code?: string; message?: string; details?: Record<string, unknown> } } | null)?.error;
  return new ApiError(
    status,
    envelope?.code ?? `HTTP_${status}`,
    envelope?.message ?? fallbackMessage,
    envelope?.details,
  );
}

/**
 * Download a file from an authenticated endpoint (e.g. /exports/:resource.csv).
 * Parses the JSON error envelope on failure and triggers the global 401 handler.
 */
export async function apiDownload(path: string, filename: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      credentials: "include",
      headers: { Accept: "text/csv" },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Could not reach the server. Check your connection and try again.",
    );
  }

  if (!res.ok) {
    let data: unknown = null;
    try {
      const text = await res.text();
      if (text) data = JSON.parse(text);
    } catch {
      data = null;
    }
    const error = errorFromEnvelope(res.status, data, `Download failed (${res.status})`);
    if (res.status === 401) unauthorizedHandler?.();
    throw error;
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Human-readable message from any thrown value (never [object Object]). */
export function apiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return "Something went wrong. Please try again.";
}

/** String field errors from an ApiError's details object. */
export function apiFieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.details) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(err.details)) {
    if (typeof value === "string") out[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = String(value);
    else if (typeof value === "boolean") out[key] = String(value);
    else if (Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string")) {
      out[key] = value.join(", ");
    }
  }
  return out;
}

interface ParseFieldErrorsOptions {
  fixHint?: string | ((err: unknown) => string);
}

/**
 * Map API field errors to form fields. With `knownFields`, dotted keys map to
 * their root field; unknown keys are collected into an actionable form error.
 * Without `knownFields`, dotted keys are kept as-is (e.g. settings groups).
 */
export function parseFieldErrors(
  err: unknown,
  knownFields?: ReadonlySet<string>,
  opts?: ParseFieldErrorsOptions,
): { fieldErrors: Record<string, string>; formError: string | null } {
  const details = apiFieldErrors(err);
  const fieldErrors: Record<string, string> = {};
  const other: string[] = [];
  for (const [key, message] of Object.entries(details)) {
    if (!knownFields) {
      if (key === "_root") other.push(message);
      else fieldErrors[key] = message;
      continue;
    }
    const root = key.split(".")[0] ?? key;
    if (knownFields.has(root)) {
      fieldErrors[root] = key === root ? message : `${key}: ${message}`;
    } else {
      other.push(key === "_root" ? message : `${key}: ${message}`);
    }
  }

  let formError: string | null = null;
  if (other.length > 0) {
    formError = `${apiErrorMessage(err)} — ${other.join("; ")}`;
  } else if (Object.keys(fieldErrors).length === 0) {
    formError = apiErrorMessage(err);
  } else if (opts?.fixHint) {
    formError = typeof opts.fixHint === "function" ? opts.fixHint(err) : opts.fixHint;
  }
  return { fieldErrors, formError };
}

export function isApiErrorStatus(err: unknown, status: number): boolean {
  return err instanceof ApiError && err.status === status;
}
