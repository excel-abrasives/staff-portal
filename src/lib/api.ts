import type { Paged } from "./types";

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

type PasswordChangeRequiredHandler = () => void;
let passwordChangeRequiredHandler: PasswordChangeRequiredHandler | null = null;

/** Registered by AuthProvider so a `PASSWORD_CHANGE_REQUIRED` 403 forces the change-password state. */
export function setPasswordChangeRequiredHandler(handler: PasswordChangeRequiredHandler | null): void {
  passwordChangeRequiredHandler = handler;
}

/** Auth endpoints whose 401s are handled by their own screens, not the global redirect. */
const LOCAL_401_PATHS = ["/auth/login", "/auth/me", "/auth/logout", "/auth/change-password"];

/** Endpoints still allowed by the backend while mustChangePassword is set (no forced-modal trigger). */
const PASSWORD_CHANGE_ALLOWED_PATHS = [
  "/auth/me",
  "/auth/change-password",
  "/auth/logout",
  "/auth/app/refresh",
];

function matchesPath(path: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}?`));
}

const REQUEST_TIMEOUT_MS = 20_000;
const TIMEOUT_MESSAGE = "The server took too long to respond. Try again.";

interface RequestSignal {
  signal: AbortSignal;
  timedOut: () => boolean;
  cleanup: () => void;
}

/** Combine the caller's abort signal with a default request timeout (with a fallback when AbortSignal.any/timeout are unavailable). */
function createRequestSignal(callerSignal: AbortSignal | undefined): RequestSignal {
  let timedOut = false;
  let timeoutSignal: AbortSignal;
  let clearTimer: (() => void) | undefined;

  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  } else {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);
    timeoutSignal = controller.signal;
    clearTimer = () => clearTimeout(timer);
  }
  timeoutSignal.addEventListener(
    "abort",
    () => {
      timedOut = true;
    },
    { once: true },
  );

  let signal: AbortSignal;
  if (!callerSignal) {
    signal = timeoutSignal;
  } else if (typeof AbortSignal !== "undefined" && typeof AbortSignal.any === "function") {
    signal = AbortSignal.any([callerSignal, timeoutSignal]);
  } else {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (callerSignal.aborted || timeoutSignal.aborted) controller.abort();
    else {
      callerSignal.addEventListener("abort", abort, { once: true });
      timeoutSignal.addEventListener("abort", abort, { once: true });
    }
    signal = controller.signal;
  }

  return { signal, timedOut: () => timedOut, cleanup: () => clearTimer?.() };
}

function toRequestError(err: unknown, timedOut: boolean): unknown {
  if (timedOut || (err instanceof DOMException && err.name === "TimeoutError")) {
    return new ApiError(0, "TIMEOUT", TIMEOUT_MESSAGE);
  }
  if (err instanceof DOMException && err.name === "AbortError") return err;
  if (err instanceof Error && err.name === "AbortError") return err;
  return new ApiError(
    0,
    "NETWORK_ERROR",
    "Could not reach the server. Check your connection and try again.",
  );
}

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

  const requestSignal = createRequestSignal(options.signal);
  let res: Response;
  let text: string;
  try {
    res = await fetch(`/api/v1${path}`, {
      method,
      headers,
      body,
      credentials: "include",
      signal: requestSignal.signal,
    });
    if (res.status === 204) return undefined as T;
    text = await res.text();
  } catch (err) {
    throw toRequestError(err, requestSignal.timedOut());
  } finally {
    requestSignal.cleanup();
  }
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
    if (!options.skipAuthRedirect && res.status === 401 && !matchesPath(path, LOCAL_401_PATHS)) {
      unauthorizedHandler?.();
    } else if (
      !options.skipAuthRedirect &&
      res.status === 403 &&
      error.code === "PASSWORD_CHANGE_REQUIRED" &&
      !matchesPath(path, PASSWORD_CHANGE_ALLOWED_PATHS)
    ) {
      passwordChangeRequiredHandler?.();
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

/** New `Idempotency-Key` header value for a create/claim mutation. */
export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Fetch every page of a cursor-paginated list endpoint (`?limit=100`). */
export async function fetchAllPages<T>(path: string, signal?: AbortSignal): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null | undefined;
  for (let page = 0; page < 50; page += 1) {
    const params = new URLSearchParams({ limit: "100" });
    if (cursor) params.set("cursor", cursor);
    const res = await apiGet<Paged<T>>(`${path}?${params.toString()}`, signal);
    items.push(...res.items);
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return items;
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
export async function apiDownload(path: string, filename: string, signal?: AbortSignal): Promise<void> {
  return downloadFile(path, filename, "text/csv", signal);
}

/** Download a binary attachment (e.g. the .xlsx import template) with a custom Accept header. */
export async function apiDownloadFile(
  path: string,
  filename: string,
  accept: string,
  signal?: AbortSignal,
): Promise<void> {
  return downloadFile(path, filename, accept, signal);
}

async function downloadFile(
  path: string,
  filename: string,
  accept: string,
  signal?: AbortSignal,
): Promise<void> {
  const requestSignal = createRequestSignal(signal);
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      credentials: "include",
      headers: { Accept: accept },
      signal: requestSignal.signal,
    });
  } catch (err) {
    throw toRequestError(err, requestSignal.timedOut());
  } finally {
    requestSignal.cleanup();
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
    else if (
      res.status === 403 &&
      error.code === "PASSWORD_CHANGE_REQUIRED" &&
      !matchesPath(path, PASSWORD_CHANGE_ALLOWED_PATHS)
    ) {
      passwordChangeRequiredHandler?.();
    }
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

/** True for network/timeout/5xx failures where the mutation may have reached the server. */
export function isAmbiguousApiError(err: unknown): boolean {
  return !(err instanceof ApiError) || err.status === 0 || err.status >= 500;
}
