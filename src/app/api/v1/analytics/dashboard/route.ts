import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok } from "@/lib/api-helpers";
import { getDashboardOverview } from "@/services/analytics.service";

export async function GET(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const db = getDb();
    const dashboard = await getDashboardOverview(db, auth.userId);
    return ok(dashboard);
  } catch (err) {
    return handleApiError(err);
  }
}
