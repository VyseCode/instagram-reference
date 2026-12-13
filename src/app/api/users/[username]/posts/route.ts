import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { clampLimit } from "@/lib/pagination";
import { getUserPosts } from "@/lib/services/posts-service";

export async function GET(request: Request, ctx: { params: Promise<{ username: string }> }) {
  try {
    const session = await requireUser();
    const { username } = await ctx.params;
    const url = new URL(request.url);
    const tab = url.searchParams.get("tab") ?? "posts";
    const limit = clampLimit(url.searchParams.get("limit"), 24, 50);
    return ok(await getUserPosts(session.userId, username, tab, url.searchParams.get("cursor") ?? undefined, limit));
  } catch (error) {
    return handleError(error);
  }
}
