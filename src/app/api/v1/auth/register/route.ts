import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ensureDbReady, createDefaultUpperLowerPlanForUser } from "@/db/bootstrap";
import {
  hashPassword,
  issueAuthSession,
  setAuthCookies,
} from "@/lib/auth";
import { ApiError, created, handleApiError, parseBody } from "@/lib/api-helpers";

const RegisterSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(255),
  password: z.string().min(6).max(128),
  includeStarterPlan: z.boolean().optional().default(true),
  preferredUnits: z.enum(["kg", "lb"]).optional().default("kg"),
  timezone: z.string().max(64).optional().default("UTC"),
});

export async function POST(request: Request) {
  try {
    await ensureDbReady();
    const body = await parseBody(request, RegisterSchema);
    const db = getDb();
    const email = body.email.trim().toLowerCase();

    const [existing] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);

    if (existing) {
      throw new ApiError(409, "An account with this email already exists", "EMAIL_EXISTS");
    }

    const passwordHash = await hashPassword(body.password);
    const [user] = await db
      .insert(schema.users)
      .values({
        name: body.name.trim(),
        email,
        passwordHash,
      })
      .returning();

    await db.insert(schema.userProfiles).values({
      userId: user.id,
      preferredUnits: body.preferredUnits,
      timezone: body.timezone,
      experienceLevel: "intermediate",
      bodyweightLoadMode: "added_load",
      defaultRestSeconds: 120,
    });

    if (body.includeStarterPlan) {
      await createDefaultUpperLowerPlanForUser(db, user.id, true);
    }

    const tokens = await issueAuthSession({
      userId: user.id,
      email: user.email,
      name: user.name,
    });
    await setAuthCookies(tokens.accessToken, tokens.refreshToken);

    return created({
      user: { id: user.id, name: user.name, email: user.email },
      accessToken: tokens.accessToken,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
