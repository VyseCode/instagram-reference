import { handleError, ok, readJson } from "@/lib/errors";
import { createCommentSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/auth";
import { addComment } from "@/lib/services/posts-service";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const input = createCommentSchema.parse(await readJson(request));
    const comment = await addComment(session.userId, id, input);
    return ok({ comment }, 201);
  } catch (error) {
    return handleError(error);
  }
}
