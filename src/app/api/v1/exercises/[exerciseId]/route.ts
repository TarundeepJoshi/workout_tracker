import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok, parseBody } from "@/lib/api-helpers";
import {
  deleteCustomExercise,
  ExerciseInputSchema,
  getExerciseDetail,
  updateExercise,
} from "@/services/exercises.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ exerciseId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { exerciseId } = await context.params;
    const db = getDb();
    const detail = await getExerciseDetail(db, auth.userId, exerciseId);
    return ok(detail);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ exerciseId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { exerciseId } = await context.params;
    const body = await parseBody(request, ExerciseInputSchema.partial());
    const db = getDb();
    const updated = await updateExercise(db, auth.userId, exerciseId, body);
    return ok(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ exerciseId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { exerciseId } = await context.params;
    const db = getDb();
    const res = await deleteCustomExercise(db, auth.userId, exerciseId);
    return ok(res);
  } catch (err) {
    return handleApiError(err);
  }
}
