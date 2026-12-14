import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { declineFollowRequest } from "@/lib/services/social-service";

export async function POST(_request: Request, ctx: { params: Promise<{ username: string }> }) {
  try {
    const session = await requireUser();
    const { username } = await ctx.params;
    return ok(await declineFollowRequest(session.userId, username));
  } catch (error) {
    return handleError(error);
  }
}
