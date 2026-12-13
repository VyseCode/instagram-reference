import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { toggleLike } from "@/lib/services/posts-service";

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    return ok(await toggleLike(session.userId, id));
  } catch (error) {
    return handleError(error);
  }
}
