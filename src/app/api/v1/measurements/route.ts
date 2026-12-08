import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, created, handleApiError, ok, parseBody } from "@/lib/api-helpers";

const MeasurementSchema = z.object({
  measurementType: z.enum(["bodyweight", "height", "chest", "waist", "arm", "thigh", "calf"]),
  value: z.number().positive().max(1000),
  unit: z.enum(["kg", "lb", "cm", "in"]).default("kg"),
  notes: z.string().max(500).optional().default(""),
  recordedAt: z.string().optional(),
});

export async function GET(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { searchParams } = new URL(request.url);
    const typeFilter = searchParams.get("type");
    const db = getDb();

    const rows = await db
      .select()
      .from(schema.bodyMeasurements)
      .where(
        typeFilter
          ? and(
              eq(schema.bodyMeasurements.userId, auth.userId),
              eq(schema.bodyMeasurements.measurementType, typeFilter)
            )
          : eq(schema.bodyMeasurements.userId, auth.userId)
      )
      .orderBy(desc(schema.bodyMeasurements.recordedAt));

    return ok(rows.map((r) => ({ ...r, value: Number(r.value) })));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const body = await parseBody(request, MeasurementSchema);
    const db = getDb();

    const recordedAt = body.recordedAt ? new Date(body.recordedAt) : new Date();
    const [inserted] = await db
      .insert(schema.bodyMeasurements)
      .values({
        userId: auth.userId,
        measurementType: body.measurementType,
        value: String(body.value),
        unit: body.unit ?? "kg",
        notes: body.notes ?? "",
        recordedAt,
      })
      .returning();

    // Also update profile weight/height if bodyweight or height logged in kg/cm
    if (body.measurementType === "bodyweight" && body.unit === "kg") {
      await db
        .update(schema.userProfiles)
        .set({ weightKg: String(body.value), updatedAt: new Date() })
        .where(eq(schema.userProfiles.userId, auth.userId));
    }

    return created({ ...inserted, value: Number(inserted.value) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) throw new ApiError(400, "Measurement id required", "MISSING_ID");
    const db = getDb();

    await db
      .delete(schema.bodyMeasurements)
      .where(
        and(eq(schema.bodyMeasurements.id, id), eq(schema.bodyMeasurements.userId, auth.userId))
      );

    return ok({ deleted: true, id });
  } catch (err) {
    return handleApiError(err);
  }
}
