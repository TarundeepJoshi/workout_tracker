import { z } from "zod";
import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, created, handleApiError, parseBody } from "@/lib/api-helpers";
import { startWorkoutSession } from "@/services/sessions.service";

const StartSessionSchema = z.object({
  planId: z.string().uuid(),
  planDayId: z.string().uuid(),
  sessionName: z.string().max(160).optional(),
  clientKey: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const body = await parseBody(request, StartSessionSchema);
    const db = getDb();
    const session = await startWorkoutSession(db, auth.userId, body);
    return created(session);
  } catch (err) {
    return handleApiError(err);
  }
}
