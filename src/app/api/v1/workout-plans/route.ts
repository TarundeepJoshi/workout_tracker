import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, created, handleApiError, ok, parseBody } from "@/lib/api-helpers";
import { createPlan, listUserPlans, UpsertPlanInputSchema } from "@/services/plans.service";

export async function GET(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const db = getDb();
    const plans = await listUserPlans(db, auth.userId);
    return ok(plans);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const body = await parseBody(request, UpsertPlanInputSchema);
    const db = getDb();
    const plan = await createPlan(db, auth.userId, body);
    return created(plan);
  } catch (err) {
    return handleApiError(err);
  }
}
