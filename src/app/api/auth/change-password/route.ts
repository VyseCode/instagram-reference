import { handleError, ok, readJson } from "@/lib/errors";
import { changePasswordSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/auth";
import { changePassword } from "@/lib/services/auth-service";

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const input = changePasswordSchema.parse(await readJson(request));
    await changePassword(session.userId, input);
    return ok({ changed: true });
  } catch (error) {
    return handleError(error);
  }
}
