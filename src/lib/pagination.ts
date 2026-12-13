import { z } from "zod";

export const cursorQuerySchema = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type Cursor = { createdAt: string; id: string };

export function encodeCursor(createdAt: Date | string, id: string): string {
  const payload = JSON.stringify({
    createdAt: createdAt instanceof Date ? createdAt.toISOString() : createdAt,
    id,
  });
  return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeCursor(raw: string | undefined): Cursor | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Cursor;
    if (typeof parsed.createdAt !== "string" || typeof parsed.id !== "string") return null;
    if (!/^[a-f\d]{24}$/i.test(parsed.id)) return null;
    if (Number.isNaN(Date.parse(parsed.createdAt))) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Mongo filter for "older than cursor" in a {createdAt:-1,_id:-1} sort. */
export function cursorFilter(cursor: Cursor | null) {
  if (!cursor) return {};
  const at = new Date(cursor.createdAt);
  return {
    $or: [{ createdAt: { $lt: at } }, { createdAt: at, _id: { $lt: cursor.id } }],
  };
}

export function clampLimit(raw: string | null | undefined, fallback = 20, max = 50): number {
  const n = Number.parseInt(raw ?? "", 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(Math.max(n, 1), max);
}
