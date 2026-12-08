import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok } from "@/lib/api-helpers";
import { listWorkoutHistory } from "@/services/history.service";

export async function GET(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { searchParams } = new URL(request.url);
    const db = getDb();
    const history = await listWorkoutHistory(db, auth.userId, {
      planId: searchParams.get("planId") || undefined,
      status: searchParams.get("status") || undefined,
      exerciseId: searchParams.get("exerciseId") || undefined,
      startDate: searchParams.get("startDate") || undefined,
      endDate: searchParams.get("endDate") || undefined,
      search: searchParams.get("search") || undefined,
    });
    return ok(history);
  } catch (err) {
    return handleApiError(err);
  }
}
