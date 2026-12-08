import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok, parseBody } from "@/lib/api-helpers";

const UpdateSessionExSchema = z.object({
  status: z.enum(["pending", "in_progress", "completed", "skipped"]).optional(),
  notes: z.string().max(1000).optional(),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ sessionExerciseId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { sessionExerciseId } = await context.params;
    const body = await parseBody(request, UpdateSessionExSchema);
    const db = getDb();

    const [row] = await db
      .select({
        id: schema.sessionExercises.id,
        sessionUserId: schema.workoutSessions.userId,
      })
      .from(schema.sessionExercises)
      .innerJoin(
        schema.workoutSessions,
        eq(schema.sessionExercises.sessionId, schema.workoutSessions.id)
      )
      .where(eq(schema.sessionExercises.id, sessionExerciseId))
      .limit(1);

    if (!row || row.sessionUserId !== auth.userId) {
      throw new ApiError(404, "Session exercise not found", "SESSION_EXERCISE_NOT_FOUND");
    }

    const patch: Record<string, unknown> = {};
    if (body.status !== undefined) patch.status = body.status;
    if (body.notes !== undefined) patch.notes = body.notes;

    const [updated] = await db
      .update(schema.sessionExercises)
      .set(patch)
      .where(eq(schema.sessionExercises.id, sessionExerciseId))
      .returning();

    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
