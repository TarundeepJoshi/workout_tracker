import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok } from "@/lib/api-helpers";
import { activatePlan } from "@/services/plans.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ planId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { planId } = await context.params;
    const db = getDb();
    const plan = await activatePlan(db, auth.userId, planId);
    return ok(plan);
  } catch (err) {
    return handleApiError(err);
  }
}
