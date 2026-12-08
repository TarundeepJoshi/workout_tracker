import { z } from "zod";
import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok, parseBody } from "@/lib/api-helpers";
import { deleteWorkoutSet, updateWorkoutSet } from "@/services/sessions.service";

const UpdateSetSchema = z.object({
  weightKg: z.number().min(0).max(2000).nullable().optional(),
  reps: z.number().int().min(0).max(500).nullable().optional(),
  rir: z.number().min(0).max(10).nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
  restSeconds: z.number().int().min(0).max(900).nullable().optional(),
  isWarmup: z.boolean().optional(),
  completed: z.boolean().optional(),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ setId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { setId } = await context.params;
    const body = await parseBody(request, UpdateSetSchema);
    const db = getDb();
    const updated = await updateWorkoutSet(db, auth.userId, setId, body);
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ setId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { setId } = await context.params;
    const db = getDb();
    const res = await deleteWorkoutSet(db, auth.userId, setId);
    return ok(res);
  } catch (err) {
    return handleApiError(err);
  }
}
