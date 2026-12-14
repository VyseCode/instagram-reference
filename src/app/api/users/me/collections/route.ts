import { handleError, ok, readJson } from "@/lib/errors";
import { createCollectionSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/auth";
import { createCollection, listMyCollections } from "@/lib/services/collections-service";

export async function GET() {
  try {
    const session = await requireUser();
    return ok(await listMyCollections(session.userId));
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const input = createCollectionSchema.parse(await readJson(request));
    const collection = await createCollection(session.userId, input);
    return ok({ collection }, 201);
  } catch (error) {
    return handleError(error);
  }
}
