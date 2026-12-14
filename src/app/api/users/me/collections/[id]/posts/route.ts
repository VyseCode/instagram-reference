import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { clampLimit } from "@/lib/pagination";
import { getCollectionPosts } from "@/lib/services/collections-service";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const url = new URL(request.url);
    const limit = clampLimit(url.searchParams.get("limit"), 24, 50);
    return ok(await getCollectionPosts(session.userId, id, url.searchParams.get("cursor") ?? undefined, limit));
  } catch (error) {
    return handleError(error);
  }
}
