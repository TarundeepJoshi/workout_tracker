import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok } from "@/lib/api-helpers";
import { getExerciseProgression } from "@/services/analytics.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ exerciseId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { exerciseId } = await context.params;
    const db = getDb();
    const series = await getExerciseProgression(db, auth.userId, exerciseId);
    return ok(series);
  } catch (err) {
    return handleApiError(err);
  }
}
