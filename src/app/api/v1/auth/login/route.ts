import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureDbReady } from "@/db/bootstrap";
import {
  issueAuthSession,
  setAuthCookies,
  verifyPassword,
} from "@/lib/auth";
import { ApiError, handleApiError, ok, parseBody } from "@/lib/api-helpers";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    await ensureDbReady();
    const body = await parseBody(request, LoginSchema);
    const db = getDb();
    const email = body.email.trim().toLowerCase();

    const [user] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);

    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      throw new ApiError(401, "Invalid email or password", "INVALID_CREDENTIALS");
    }

    const tokens = await issueAuthSession({
      userId: user.id,
      email: user.email,
      name: user.name,
    });
    await setAuthCookies(tokens.accessToken, tokens.refreshToken);

    return ok({
      user: { id: user.id, name: user.name, email: user.email },
      accessToken: tokens.accessToken,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
