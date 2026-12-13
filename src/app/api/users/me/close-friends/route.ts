import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { getCloseFriends } from "@/lib/services/social-service";

export async function GET() {
  try {
    const session = await requireUser();
    return ok({ closeFriends: await getCloseFriends(session.userId) });
  } catch (error) {
    return handleError(error);
  }
}
