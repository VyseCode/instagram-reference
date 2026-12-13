import { handleError, ok } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { getInsights } from "@/lib/services/insights-service";

export async function GET() {
  try {
    const session = await requireUser();
    return ok(await getInsights(session.userId));
  } catch (error) {
    return handleError(error);
  }
}
