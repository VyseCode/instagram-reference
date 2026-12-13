import { cookies } from "next/headers";
import { handleError, ok, readJson } from "@/lib/errors";
import { registerSchema } from "@/lib/schemas";
import { registerUser } from "@/lib/services/auth-service";
import { signSession, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const input = registerSchema.parse(await readJson(request));
    const { user, userId, email } = await registerUser(input);
    const token = await signSession({ userId, email });
    (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions());
    return ok({ user }, 201);
  } catch (error) {
    return handleError(error);
  }
}
