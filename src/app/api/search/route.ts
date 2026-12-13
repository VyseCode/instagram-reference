import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { clampLimit } from "@/lib/pagination";
import { searchAll } from "@/lib/services/social-service";

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const url = new URL(request.url);
    const q = url.searchParams.get("q") ?? "";
    const limit = clampLimit(url.searchParams.get("limit"), 20, 50);
    return ok(await searchAll(session.userId, q, limit));
  } catch (error) {
    return handleError(error);
  }
}
