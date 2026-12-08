import { z } from "zod";
import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok, parseBody } from "@/lib/api-helpers";
import { completeWorkoutSession } from "@/services/sessions.service";

const CompleteSchema = z.object({
  notes: z.string().max(2000).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { sessionId } = await context.params;
    let notes: string | undefined;
    try {
      const body = await parseBody(request, CompleteSchema);
      notes = body.notes;
    } catch {
      notes = undefined;
    }
    const db = getDb();
    const result = await completeWorkoutSession(db, auth.userId, sessionId, notes);
    return ok(result);
  } catch (err) {
    return handleApiError(err);
  }
}
