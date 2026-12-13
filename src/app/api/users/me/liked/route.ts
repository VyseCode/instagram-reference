import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { clampLimit } from "@/lib/pagination";
import { getMyPosts } from "@/lib/services/posts-service";

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const url = new URL(request.url);
    const limit = clampLimit(url.searchParams.get("limit"), 24, 50);
    return ok(await getMyPosts(session.userId, "liked", url.searchParams.get("cursor") ?? undefined, limit));
  } catch (error) {
    return handleError(error);
  }
}
