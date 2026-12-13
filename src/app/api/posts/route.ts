import { handleError, ok, readJson } from "@/lib/errors";
import { createPostSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/auth";
import { createPost } from "@/lib/services/posts-service";

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const input = createPostSchema.parse(await readJson(request));
    const post = await createPost(session.userId, input);
    return ok({ post }, 201);
  } catch (error) {
    return handleError(error);
  }
}
