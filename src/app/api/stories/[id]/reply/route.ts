import { handleError, ok, readJson } from "@/lib/errors";
import { storyReplySchema } from "@/lib/schemas";
import { requireUser } from "@/lib/auth";
import { replyToStory } from "@/lib/services/social-service";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const input = storyReplySchema.parse(await readJson(request));
    return ok(await replyToStory(session.userId, id, input.body), 201);
  } catch (error) {
    return handleError(error);
  }
}
