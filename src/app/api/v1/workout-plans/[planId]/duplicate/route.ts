import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, created, handleApiError } from "@/lib/api-helpers";
import { duplicatePlan } from "@/services/plans.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ planId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { planId } = await context.params;
    const db = getDb();
    const copy = await duplicatePlan(db, auth.userId, planId);
    return created(copy);
  } catch (err) {
    return handleApiError(err);
  }
}
