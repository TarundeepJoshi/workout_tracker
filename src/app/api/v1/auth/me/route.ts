import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok, parseBody } from "@/lib/api-helpers";

const ProfileUpdateSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  weightKg: z.number().min(20).max(400).nullable().optional(),
  heightCm: z.number().min(80).max(260).nullable().optional(),
  experienceLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  preferredUnits: z.enum(["kg", "lb"]).optional(),
  timezone: z.string().min(1).max(64).optional(),
  bodyweightLoadMode: z.enum(["added_load", "bodyweight_only", "estimated_effective"]).optional(),
  defaultRestSeconds: z.number().int().min(15).max(600).optional(),
});

export async function GET(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");

    const db = getDb();
    const [user] = await db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        createdAt: schema.users.createdAt,
      })
      .from(schema.users)
      .where(eq(schema.users.id, auth.userId))
      .limit(1);

    const [profile] = await db
      .select()
      .from(schema.userProfiles)
      .where(eq(schema.userProfiles.userId, auth.userId))
      .limit(1);

    return ok({
      user,
      profile: profile
        ? {
            ...profile,
            weightKg: profile.weightKg !== null ? Number(profile.weightKg) : null,
            heightCm: profile.heightCm !== null ? Number(profile.heightCm) : null,
          }
        : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");

    const body = await parseBody(request, ProfileUpdateSchema);
    const db = getDb();

    if (body.name) {
      await db
        .update(schema.users)
        .set({ name: body.name.trim(), updatedAt: new Date() })
        .where(eq(schema.users.id, auth.userId));
    }

    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (body.weightKg !== undefined) {
      patch.weightKg = body.weightKg !== null ? String(body.weightKg) : null;
    }
    if (body.heightCm !== undefined) {
      patch.heightCm = body.heightCm !== null ? String(body.heightCm) : null;
    }
    if (body.experienceLevel !== undefined) patch.experienceLevel = body.experienceLevel;
    if (body.preferredUnits !== undefined) patch.preferredUnits = body.preferredUnits;
    if (body.timezone !== undefined) patch.timezone = body.timezone;
    if (body.bodyweightLoadMode !== undefined) patch.bodyweightLoadMode = body.bodyweightLoadMode;
    if (body.defaultRestSeconds !== undefined) patch.defaultRestSeconds = body.defaultRestSeconds;

    await db
      .update(schema.userProfiles)
      .set(patch)
      .where(eq(schema.userProfiles.userId, auth.userId));

    return GET(request);
  } catch (err) {
    return handleApiError(err);
  }
}
