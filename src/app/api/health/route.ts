import { connectDB } from "@/lib/db";
import { fail, ok } from "@/lib/errors";

export async function GET() {
  try {
    await connectDB();
    return ok({ status: "ok" });
  } catch {
    return fail("Database unavailable.", 503, "unavailable");
  }
}
