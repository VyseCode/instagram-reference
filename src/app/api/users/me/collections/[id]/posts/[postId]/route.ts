import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { setSaveCollection } from "@/lib/services/collections-service";

type Ctx = { params: Promise<{ id: string; postId: string }> };

export async function POST(_request: Request, ctx: Ctx) {
  try {
    const session = await requireUser();
    const { id, postId } = await ctx.params;
    return ok(await setSaveCollection(session.userId, id, postId, true));
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, ctx: Ctx) {
  try {
    const session = await requireUser();
    const { id, postId } = await ctx.params;
    return ok(await setSaveCollection(session.userId, id, postId, false));
  } catch (error) {
    return handleError(error);
  }
}
