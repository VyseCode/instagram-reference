import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { clampLimit } from "@/lib/pagination";
import { getFollowRequests } from "@/lib/services/social-service";

export async function GET(request: Request) {
  try {
    const session = await requireUser();
    const url = new URL(request.url);
    const limit = clampLimit(url.searchParams.get("limit"), 20, 50);
    return ok(await getFollowRequests(session.userId, url.searchParams.get("cursor") ?? undefined, limit));
  } catch (error) {
    return handleError(error);
  }
}
