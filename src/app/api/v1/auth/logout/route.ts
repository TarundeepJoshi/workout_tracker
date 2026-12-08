import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureDbReady } from "@/db/bootstrap";
import { REFRESH_COOKIE, clearAuthCookies, sha256 } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/api-helpers";

export async function POST() {
  try {
    await ensureDbReady();
    const cookieStore = await cookies();
    const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;
    if (refreshToken) {
      const db = getDb();
      await db
        .update(schema.refreshTokens)
        .set({ revokedAt: new Date() })
        .where(eq(schema.refreshTokens.tokenHash, sha256(refreshToken)));
    }
    await clearAuthCookies();
    return ok({ loggedOut: true });
  } catch (err) {
    return handleApiError(err);
  }
}
