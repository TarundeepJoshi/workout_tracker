import { getDb, schema } from "@/db";
import { ensureDbReady } from "@/db/bootstrap";
import { handleApiError, ok } from "@/lib/api-helpers";

export async function GET() {
  try {
    await ensureDbReady();
    const db = getDb();
    const groups = await db.select().from(schema.muscleGroups);
    groups.sort((a, b) => a.name.localeCompare(b.name));
    return ok(groups);
  } catch (err) {
    return handleApiError(err);
  }
}
