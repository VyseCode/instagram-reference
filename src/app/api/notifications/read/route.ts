import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { markNotificationsRead } from "@/lib/services/social-service";

export async function POST() {
  try {
    const session = await requireUser();
    return ok(await markNotificationsRead(session.userId));
  } catch (error) {
    return handleError(error);
  }
}
