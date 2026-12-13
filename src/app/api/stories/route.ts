import { handleError, ok, readJson } from "@/lib/errors";
import { createStorySchema } from "@/lib/schemas";
import { requireUser } from "@/lib/auth";
import { createStory, getStories } from "@/lib/services/social-service";

export async function GET() {
  try {
    const session = await requireUser();
    const groups = await getStories(session.userId);
    return ok({ groups });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const input = createStorySchema.parse(await readJson(request));
    const story = await createStory(session.userId, input);
    return ok({ story }, 201);
  } catch (error) {
    return handleError(error);
  }
}
