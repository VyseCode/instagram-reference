import { handleError, ok, readJson } from "@/lib/errors";
import { updateProfileSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/auth";
import { updateProfile } from "@/lib/services/auth-service";

export async function PATCH(request: Request) {
  try {
    const session = await requireUser();
    const input = updateProfileSchema.parse(await readJson(request));
    const user = await updateProfile(session.userId, input as unknown as Record<string, unknown>);
    return ok({ user });
  } catch (error) {
    return handleError(error);
  }
}
