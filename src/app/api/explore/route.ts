import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { clampLimit } from "@/lib/pagination";
import { getExplore } from "@/lib/services/posts-service";

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const url = new URL(request.url);
    const limit = clampLimit(url.searchParams.get("limit"), 24, 50);
    const result = await getExplore(session.userId, url.searchParams.get("cursor") ?? undefined, limit);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
