import { handleError, ok } from "@/lib/errors";
import { getSession } from "@/lib/auth";
import { getMeFull } from "@/lib/services/auth-service";
import { getUnreadCounts } from "@/lib/services/social-service";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) return ok({ user: null });
    const user = await getMeFull(session.userId);
    if (!user) return ok({ user: null });
    const unread = await getUnreadCounts(session.userId);
    return ok({ user, unread });
  } catch (error) {
    return handleError(error);
  }
}
