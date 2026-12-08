import { getDb } from "@/db";
import { createDefaultUpperLowerPlanForUser } from "@/db/bootstrap";
import { getAuthUser } from "@/lib/auth";
import { ApiError, created, handleApiError } from "@/lib/api-helpers";
import { getPlanDetail } from "@/services/plans.service";

export async function POST(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const db = getDb();
    const planId = await createDefaultUpperLowerPlanForUser(db, auth.userId, false);
    const plan = await getPlanDetail(db, auth.userId, planId);
    return created(plan);
  } catch (err) {
    return handleApiError(err);
  }
}
