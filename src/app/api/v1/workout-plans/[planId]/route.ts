import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok, parseBody } from "@/lib/api-helpers";
import {
  deletePlan,
  getPlanDetail,
  updatePlanWithNewVersion,
  UpsertPlanInputSchema,
} from "@/services/plans.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ planId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { planId } = await context.params;
    const db = getDb();
    const plan = await getPlanDetail(db, auth.userId, planId);
    return ok(plan);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ planId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { planId } = await context.params;
    const body = await parseBody(request, UpsertPlanInputSchema);
    const db = getDb();
    const updated = await updatePlanWithNewVersion(db, auth.userId, planId, body);
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ planId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { planId } = await context.params;
    const db = getDb();
    const res = await deletePlan(db, auth.userId, planId);
    return ok(res);
  } catch (err) {
    return handleApiError(err);
  }
}
