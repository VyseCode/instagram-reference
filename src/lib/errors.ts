import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
    public readonly code = "error",
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function ok<T>(data: T, status = 200, meta?: Record<string, unknown>) {
  return NextResponse.json(meta ? { ok: true, data, meta } : { ok: true, data }, { status });
}

export function fail(message: string, status = 400, code = "error", details?: unknown) {
  const error: Record<string, unknown> = { code, message };
  if (details !== undefined) error.details = details;
  return NextResponse.json({ ok: false, error }, { status });
}

export function handleError(error: unknown) {
  if (error instanceof ApiError) {
    return fail(error.message, error.status, error.code);
  }
  if (error instanceof ZodError) {
    const first = error.issues[0];
    return fail(first?.message ?? "Invalid input.", 400, "validation", {
      fields: error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  if (error && typeof error === "object" && "code" in error && (error as { code: unknown }).code === 11000) {
    return fail("That value is already in use.", 409, "conflict");
  }
  if (error && typeof error === "object" && "name" in error && (error as { name: unknown }).name === "ValidationError") {
    return fail("The record did not pass validation.", 400, "validation");
  }
  if (
    error &&
    typeof error === "object" &&
    "name" in error &&
    ((error as { name: unknown }).name === "MongoServerSelectionError" ||
      (error as { name: unknown }).name === "MongoNetworkError")
  ) {
    return fail("Database unavailable. Check that MongoDB is running.", 503, "unavailable");
  }
  console.error("[api] unexpected error:", error);
  return fail("Something went wrong. Please try again.", 500, "internal");
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError("Request body must be valid JSON.", 400, "validation");
  }
}

export const notFound = (what = "Resource") => new ApiError(`${what} not found.`, 404, "not_found");
export const forbidden = (msg = "You do not have permission to do that.") =>
  new ApiError(msg, 403, "forbidden");
export const unauthorized = (msg = "You must be signed in to do that.") =>
  new ApiError(msg, 401, "unauthorized");
export const conflict = (msg: string) => new ApiError(msg, 409, "conflict");
