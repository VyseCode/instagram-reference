import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { getPostById, deletePost } from "@/lib/services/posts-service";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const post = await getPostById(session.userId, id);
    return ok({ post });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, ctx: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    await deletePost(session.userId, id);
    return ok({ deleted: true });
  } catch (error) {
    return handleError(error);
  }
}
