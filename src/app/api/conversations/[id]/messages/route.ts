import { handleError, ok, readJson } from "@/lib/errors";
import { createMessageSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/auth";
import { getMessages, sendMessage } from "@/lib/services/messaging-service";

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const url = new URL(request.url);
    const limit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
    return ok({ messages: await getMessages(session.userId, id, Number.isNaN(limit) ? 50 : limit) });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const input = createMessageSchema.parse(await readJson(request));
    const message = await sendMessage(session.userId, id, input.body);
    return ok({ message }, 201);
  } catch (error) {
    return handleError(error);
  }
}
