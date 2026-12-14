import { ApiError, handleError, ok } from "@/lib/errors";
import { toggleSaveSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/auth";
import { toggleSave } from "@/lib/services/posts-service";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    // Body is optional (legacy toggle sends none); when present it may file
    // the save into one of the caller's collections.
    let collectionId: string | null | undefined;
    const text = await request.text();
    if (text.trim().length > 0) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        return handleError(new ApiError("Request body must be valid JSON.", 400, "validation"));
      }
      collectionId = toggleSaveSchema.parse(parsed).collectionId;
    }
    return ok(await toggleSave(session.userId, id, collectionId));
  } catch (error) {
    return handleError(error);
  }
}
