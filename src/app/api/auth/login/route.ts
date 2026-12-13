import { cookies } from "next/headers";
import { handleError, ok, readJson } from "@/lib/errors";
import { loginSchema } from "@/lib/schemas";
import { loginUser } from "@/lib/services/auth-service";
import { signSession, sessionCookieOptions, SESSION_COOKIE } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const input = loginSchema.parse(await readJson(request));
    const { user, userId, email } = await loginUser(input);
    const token = await signSession({ userId, email });
    (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions());
    return ok({ user });
  } catch (error) {
    return handleError(error);
  }
}
