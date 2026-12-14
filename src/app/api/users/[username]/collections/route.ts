import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { listSharedCollections } from "@/lib/services/collections-service";

export async function GET(_request: Request, ctx: { params: Promise<{ username: string }> }) {
  try {
    const session = await requireUser();
    const { username } = await ctx.params;
    return ok(await listSharedCollections(username, session.userId));
  } catch (error) {
    return handleError(error);
  }
}
