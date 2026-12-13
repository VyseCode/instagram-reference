import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { markStorySeen } from "@/lib/services/social-service";

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    return ok(await markStorySeen(session.userId, id));
  } catch (error) {
    return handleError(error);
  }
}
