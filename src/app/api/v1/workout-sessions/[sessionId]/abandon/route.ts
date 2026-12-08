import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok } from "@/lib/api-helpers";
import { abandonWorkoutSession } from "@/services/sessions.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { sessionId } = await context.params;
    const db = getDb();
    const updated = await abandonWorkoutSession(db, auth.userId, sessionId);
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
