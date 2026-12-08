import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok } from "@/lib/api-helpers";
import { getActiveSession } from "@/services/sessions.service";

export async function GET(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const db = getDb();
    const active = await getActiveSession(db, auth.userId);
    return ok(active);
  } catch (err) {
    return handleApiError(err);
  }
}
