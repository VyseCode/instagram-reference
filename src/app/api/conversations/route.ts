import { handleError, ok, readJson } from "@/lib/errors";
import { createConversationSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/auth";
import { listConversations, getOrCreateConversation } from "@/lib/services/messaging-service";

export async function GET() {
  try {
    const session = await requireUser();
    return ok({ conversations: await listConversations(session.userId) });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const input = createConversationSchema.parse(await readJson(request));
    const conversation = await getOrCreateConversation(session.userId, input.userId);
    return ok({ conversation }, 201);
  } catch (error) {
    return handleError(error);
  }
}
