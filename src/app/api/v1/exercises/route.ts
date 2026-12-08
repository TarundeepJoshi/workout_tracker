import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, created, handleApiError, ok, parseBody } from "@/lib/api-helpers";
import {
  createCustomExercise,
  ExerciseInputSchema,
  listExercises,
} from "@/services/exercises.service";

export async function GET(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { searchParams } = new URL(request.url);
    const db = getDb();
    const exercises = await listExercises(db, auth.userId, {
      search: searchParams.get("search") || undefined,
      muscleSlug: searchParams.get("muscle") || undefined,
      equipment: searchParams.get("equipment") || undefined,
      movementPattern: searchParams.get("movementPattern") || undefined,
      category: searchParams.get("category") || undefined,
      favoritesOnly: searchParams.get("favorites") === "true",
    });
    return ok(exercises);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const body = await parseBody(request, ExerciseInputSchema);
    const db = getDb();
    const ex = await createCustomExercise(db, auth.userId, body);
    return created(ex);
  } catch (err) {
    return handleApiError(err);
  }
}
