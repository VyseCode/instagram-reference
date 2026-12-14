import { handleError, ok, readJson } from "@/lib/errors";
import { updateCollectionSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/auth";
import { deleteCollection, updateCollection } from "@/lib/services/collections-service";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const input = updateCollectionSchema.parse(await readJson(request));
    const collection = await updateCollection(session.userId, id, input);
    return ok({ collection });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, ctx: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    return ok(await deleteCollection(session.userId, id));
  } catch (error) {
    return handleError(error);
  }
}
