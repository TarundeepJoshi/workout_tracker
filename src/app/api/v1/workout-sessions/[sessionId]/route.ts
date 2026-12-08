import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok, parseBody } from "@/lib/api-helpers";
import { getSessionDetail } from "@/services/sessions.service";
import { deleteHistoricalSession } from "@/services/history.service";

const UpdateSessionSchema = z.object({
  sessionName: z.string().min(1).max(160).optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { sessionId } = await context.params;
    const db = getDb();
    const detail = await getSessionDetail(db, auth.userId, sessionId);
    return ok(detail);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { sessionId } = await context.params;
    const body = await parseBody(request, UpdateSessionSchema);
    const db = getDb();

    const [existing] = await db
      .select()
      .from(schema.workoutSessions)
      .where(
        and(eq(schema.workoutSessions.id, sessionId), eq(schema.workoutSessions.userId, auth.userId))
      )
      .limit(1);

    if (!existing) throw new ApiError(404, "Workout session not found", "SESSION_NOT_FOUND");

    await db
      .update(schema.workoutSessions)
      .set({
        ...(body.sessionName !== undefined ? { sessionName: body.sessionName } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.workoutSessions.id, sessionId));

    return ok(await getSessionDetail(db, auth.userId, sessionId));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { sessionId } = await context.params;
    const db = getDb();
    const res = await deleteHistoricalSession(db, auth.userId, sessionId);
    return ok(res);
  } catch (err) {
    return handleApiError(err);
  }
}
