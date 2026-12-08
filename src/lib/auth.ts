import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "crypto";
import { eq, and, isNull, gt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureDbReady } from "@/db/bootstrap";

export const ACCESS_COOKIE = "ironpulse_access";
export const REFRESH_COOKIE = "ironpulse_refresh";

function getAccessSecret(): Uint8Array {
  const secret =
    process.env.JWT_ACCESS_SECRET || "ironpulse-dev-access-secret-change-in-production";
  return new TextEncoder().encode(secret);
}

function getRefreshSecret(): Uint8Array {
  const secret =
    process.env.JWT_REFRESH_SECRET || "ironpulse-dev-refresh-secret-change-in-production";
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export interface AuthPayload {
  userId: string;
  email: string;
  name: string;
}

export async function signAccessToken(payload: AuthPayload): Promise<string> {
  return new SignJWT({
    sub: payload.userId,
    email: payload.email,
    name: payload.name,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(getAccessSecret());
}

export async function signRefreshToken(payload: AuthPayload): Promise<string> {
  return new SignJWT({
    sub: payload.userId,
    email: payload.email,
    name: payload.name,
    jti: randomBytes(16).toString("hex"),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getRefreshSecret());
}

export async function verifyAccessToken(token: string): Promise<AuthPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAccessSecret());
    if (!payload.sub || typeof payload.email !== "string" || typeof payload.name !== "string") {
      return null;
    }
    return {
      userId: payload.sub,
      email: payload.email,
      name: payload.name,
    };
  } catch {
    return null;
  }
}

export async function verifyRefreshToken(token: string): Promise<AuthPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getRefreshSecret());
    if (!payload.sub || typeof payload.email !== "string" || typeof payload.name !== "string") {
      return null;
    }
    return {
      userId: payload.sub,
      email: payload.email,
      name: payload.name,
    };
  } catch {
    return null;
  }
}

export async function issueAuthSession(user: AuthPayload): Promise<{
  accessToken: string;
  refreshToken: string;
}> {
  await ensureDbReady();
  const db = getDb();
  const accessToken = await signAccessToken(user);
  const refreshToken = await signRefreshToken(user);
  const tokenHash = sha256(refreshToken);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await db.insert(schema.refreshTokens).values({
    userId: user.userId,
    tokenHash,
    expiresAt,
  });

  return { accessToken, refreshToken };
}

export async function setAuthCookies(accessToken: string, refreshToken: string): Promise<void> {
  const cookieStore = await cookies();
  const isProd = process.env.NODE_ENV === "production";

  cookieStore.set(ACCESS_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 2 * 60 * 60,
  });

  cookieStore.set(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
}

export async function clearAuthCookies(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ACCESS_COOKIE);
  cookieStore.delete(REFRESH_COOKIE);
}

/**
 * Resolves the authenticated user from cookies or Authorization header.
 * Automatically attempts refresh-token rotation if access cookie is missing/expired
 * while a valid refresh cookie is present.
 */
export async function getAuthUser(request?: Request): Promise<AuthPayload | null> {
  await ensureDbReady();

  // Check Bearer token if provided in API call
  if (request) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      const verified = await verifyAccessToken(token);
      if (verified) return verified;
    }
  }

  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_COOKIE)?.value;
  if (accessToken) {
    const verified = await verifyAccessToken(accessToken);
    if (verified) return verified;
  }

  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) return null;

  const verifiedRefresh = await verifyRefreshToken(refreshToken);
  if (!verifiedRefresh) return null;

  const db = getDb();
  const tokenHash = sha256(refreshToken);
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

  if (!stored) return null;

  const [userRow] = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, stored.userId))
    .limit(1);

  if (!userRow) return null;

  return {
    userId: userRow.id,
    email: userRow.email,
    name: userRow.name,
  };
}
