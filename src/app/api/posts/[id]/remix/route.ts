import { handleError, ok, readJson } from "@/lib/errors";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { remixPost } from "@/lib/services/posts-service";

const remixSchema = z.object({ caption: z.string().trim().max(2200).default("") }).strict();

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const input = remixSchema.parse(await readJson(request).catch(() => ({})));
    const post = await remixPost(session.userId, id, input.caption);
    return ok({ post }, 201);
  } catch (error) {
    return handleError(error);
  }
}
