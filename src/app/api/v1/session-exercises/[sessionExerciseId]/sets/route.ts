import { z } from "zod";
import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, created, handleApiError, parseBody } from "@/lib/api-helpers";
import { addSetToSessionExercise } from "@/services/sessions.service";

const AddSetSchema = z.object({
  weightKg: z.number().min(0).max(2000).nullable().optional(),
  reps: z.number().int().min(0).max(500).nullable().optional(),
  rir: z.number().min(0).max(10).nullable().optional(),
  rpe: z.number().min(1).max(10).nullable().optional(),
  restSeconds: z.number().int().min(0).max(900).nullable().optional(),
  isWarmup: z.boolean().optional().default(false),
  completed: z.boolean().optional().default(false),
  clientKey: z.string().max(120).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ sessionExerciseId: string }> }
) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const { sessionExerciseId } = await context.params;
    const body = await parseBody(request, AddSetSchema);
    const db = getDb();
    const setRow = await addSetToSessionExercise(db, auth.userId, sessionExerciseId, body);
    return created(setRow);
  } catch (err) {
    return handleApiError(err);
  }
}
