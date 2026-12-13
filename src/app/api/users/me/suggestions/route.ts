import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { getSuggestions } from "@/lib/services/social-service";

export async function GET() {
  try {
    const session = await requireUser();
    return ok({ suggestions: await getSuggestions(session.userId, 5) });
  } catch (error) {
    return handleError(error);
  }
}
