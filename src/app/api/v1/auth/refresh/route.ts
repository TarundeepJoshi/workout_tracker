import { cookies } from "next/headers";
import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureDbReady } from "@/db/bootstrap";
import {
  REFRESH_COOKIE,
  issueAuthSession,
  setAuthCookies,
  sha256,
  verifyRefreshToken,
} from "@/lib/auth";
import { ApiError, handleApiError, ok } from "@/lib/api-helpers";

export async function POST() {
  try {
    await ensureDbReady();
    const cookieStore = await cookies();
    const token = cookieStore.get(REFRESH_COOKIE)?.value;
    if (!token) {
      throw new ApiError(401, "Missing refresh token", "UNAUTHORIZED");
    }

    const verified = await verifyRefreshToken(token);
    if (!verified) {
      throw new ApiError(401, "Invalid refresh token", "UNAUTHORIZED");
    }

    const db = getDb();
    const tokenHash = sha256(token);
    const [stored] = await db
      .select()
      .from(schema.refreshTokens)
      .where(
        and(
          eq(schema.refreshTokens.tokenHash, tokenHash),
          isNull(schema.refreshTokens.revokedAt),
          gt(schema.refreshTokens.expiresAt, new Date())
        )
      )
      .limit(1);

    if (!stored) {
      throw new ApiError(401, "Refresh token expired or revoked", "UNAUTHORIZED");
    }

    await db
      .update(schema.refreshTokens)
      .set({ revokedAt: new Date() })
      .where(eq(schema.refreshTokens.id, stored.id));

    const tokens = await issueAuthSession(verified);
    await setAuthCookies(tokens.accessToken, tokens.refreshToken);

    return ok({ refreshed: true, user: verified });
  } catch (err) {
    return handleApiError(err);
  }
}
