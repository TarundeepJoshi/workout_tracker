import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok } from "@/lib/api-helpers";
import { getAnalyticsData, type AnalyticsTimeframe } from "@/services/analytics.service";

export async function GET(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { searchParams } = new URL(request.url);
    const db = getDb();
    const tf = (searchParams.get("timeframe") as AnalyticsTimeframe) || "weekly";
    const data = await getAnalyticsData(db, auth.userId, {
      timeframe: tf,
      startDate: searchParams.get("startDate") || undefined,
      endDate: searchParams.get("endDate") || undefined,
      planId: searchParams.get("planId") || undefined,
      muscleSlug: searchParams.get("muscle") || undefined,
      exerciseId: searchParams.get("exerciseId") || undefined,
    });
    return ok(data);
  } catch (err) {
    return handleApiError(err);
  }
}
