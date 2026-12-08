import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureDbReady } from "@/db/bootstrap";
import { issueAuthSession, setAuthCookies } from "@/lib/auth";
import { ApiError, handleApiError, ok } from "@/lib/api-helpers";

export async function POST() {
  try {
    await ensureDbReady();
    const db = getDb();
    const [demoUser] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, "demo@ironpulse.app"))
      .limit(1);

    if (!demoUser) {
      throw new ApiError(404, "Demo account not available", "DEMO_NOT_FOUND");
    }

    const tokens = await issueAuthSession({
      userId: demoUser.id,
      email: demoUser.email,
      name: demoUser.name,
    });
    await setAuthCookies(tokens.accessToken, tokens.refreshToken);

    return ok({
      user: { id: demoUser.id, name: demoUser.name, email: demoUser.email },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
