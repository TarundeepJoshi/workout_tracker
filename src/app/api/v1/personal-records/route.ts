import { getDb } from "@/db";
import { getAuthUser } from "@/lib/auth";
import { ApiError, handleApiError, ok } from "@/lib/api-helpers";
import { getUserPersonalRecords } from "@/services/records.service";

export async function GET(request: Request) {
  try {
    const auth = await getAuthUser(request);
    if (!auth) throw new ApiError(401, "Unauthorized", "UNAUTHORIZED");
    const db = getDb();
    const prs = await getUserPersonalRecords(db, auth.userId);
    return ok(prs);
  } catch (err) {
    return handleApiError(err);
  }
}
