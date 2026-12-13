import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { clampLimit } from "@/lib/pagination";
import { getFollowList } from "@/lib/services/social-service";

export async function GET(request: Request, ctx: { params: Promise<{ username: string }> }) {
  try {
    const session = await requireUser();
    const { username } = await ctx.params;
    const url = new URL(request.url);
    const limit = clampLimit(url.searchParams.get("limit"), 20, 50);
    return ok(await getFollowList(session.userId, username, "following", url.searchParams.get("cursor") ?? undefined, limit));
  } catch (error) {
    return handleError(error);
  }
}
