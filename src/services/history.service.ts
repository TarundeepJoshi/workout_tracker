import { and, desc, eq, inArray } from "drizzle-orm";
import { schema, type AppDatabase } from "@/db";
import { ApiError } from "@/lib/api-helpers";
import { calculateSetVolume, type BodyweightLoadMode } from "@/lib/fitness-math";
import { recalculatePersonalRecords } from "./records.service";

export interface HistoryFilters {
  planId?: string;
  status?: string;
  exerciseId?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
}

export async function listWorkoutHistory(
  db: AppDatabase,
  userId: string,
  filters: HistoryFilters = {}
) {
  const [profile] = await db
    .select()
    .from(schema.userProfiles)
    .where(eq(schema.userProfiles.userId, userId))
    .limit(1);

  const userWeightKg = profile?.weightKg ? Number(profile.weightKg) : null;
  const bwMode = (profile?.bodyweightLoadMode as BodyweightLoadMode) ?? "added_load";

  const sessions = await db
    .select()
    .from(schema.workoutSessions)
    .where(eq(schema.workoutSessions.userId, userId))
    .orderBy(desc(schema.workoutSessions.startedAt));

  if (sessions.length === 0) return [];

  const sessionIds = sessions.map((s) => s.id);
  const seRows = await db
    .select()
    .from(schema.sessionExercises)
    .where(inArray(schema.sessionExercises.sessionId, sessionIds));
  seRows.sort((a, b) => a.sequenceOrder - b.sequenceOrder);

  const seIds = seRows.map((s) => s.id);
  const setRows =
    seIds.length > 0
      ? await db
          .select()
          .from(schema.workoutSets)
          .where(inArray(schema.workoutSets.sessionExerciseId, seIds))
      : [];
  setRows.sort((a, b) => a.setNumber - b.setNumber);

  const exIds = Array.from(
    new Set(seRows.map((s) => s.exerciseId).filter((id): id is string => id !== null))
  );
  const exMeta =
    exIds.length > 0
      ? await db.select().from(schema.exercises).where(inArray(schema.exercises.id, exIds))
      : [];
  const exById = new Map(exMeta.map((e) => [e.id, e]));

  const planIds = Array.from(
    new Set(sessions.map((s) => s.planId).filter((id): id is string => id !== null))
  );
  const plans =
    planIds.length > 0
      ? await db.select().from(schema.workoutPlans).where(inArray(schema.workoutPlans.id, planIds))
      : [];
  const planById = new Map(plans.map((p) => [p.id, p]));

  const pvIds = Array.from(
    new Set(sessions.map((s) => s.planVersionId).filter((id): id is string => id !== null))
  );
  const pvs =
    pvIds.length > 0
      ? await db
          .select()
          .from(schema.workoutPlanVersions)
          .where(inArray(schema.workoutPlanVersions.id, pvIds))
      : [];
  const pvById = new Map(pvs.map((v) => [v.id, v]));

  const startBound = filters.startDate ? new Date(`${filters.startDate}T00:00:00Z`) : null;
  const endBound = filters.endDate ? new Date(`${filters.endDate}T23:59:59.999Z`) : null;

  const result = [];

  for (const sess of sessions) {
    if (filters.status && sess.status !== filters.status) continue;
    if (!filters.status && sess.status === "abandoned") continue;
    if (filters.planId && sess.planId !== filters.planId) continue;
    if (startBound && sess.startedAt < startBound) continue;
    if (endBound && sess.startedAt > endBound) continue;

    const sessExercises = seRows.filter((se) => se.sessionId === sess.id);

    if (filters.exerciseId && !sessExercises.some((se) => se.exerciseId === filters.exerciseId)) {
      continue;
    }

    if (filters.search) {
      const q = filters.search.toLowerCase();
      const matchName = sess.sessionName.toLowerCase().includes(q);
      const matchEx = sessExercises.some((se) =>
        se.exerciseNameSnapshot.toLowerCase().includes(q)
      );
      if (!matchName && !matchEx) continue;
    }

    let totalVolumeKg = 0;
    let totalCompletedSets = 0;

    const exercises = sessExercises.map((se) => {
      const ex = se.exerciseId ? exById.get(se.exerciseId) : undefined;
      const sets = setRows
        .filter((ws) => ws.sessionExerciseId === se.id)
        .map((ws) => {
          const weightKg = ws.weightKg !== null ? Number(ws.weightKg) : null;
          const vol = calculateSetVolume({
            weightKg,
            reps: ws.reps,
            completed: ws.completed,
            isWarmup: ws.isWarmup,
            equipment: ex?.equipment,
            userWeightKg,
            bodyweightLoadMode: bwMode,
          });
          if (ws.completed && !ws.isWarmup) {
            totalVolumeKg += vol;
            totalCompletedSets += 1;
          }
          return {
            ...ws,
            weightKg,
            rir: ws.rir !== null ? Number(ws.rir) : null,
            rpe: ws.rpe !== null ? Number(ws.rpe) : null,
            volumeKg: vol,
          };
        });

      const topWeight = sets.reduce((m, s) => Math.max(m, s.weightKg ?? 0), 0);
      return {
        ...se,
        equipment: ex?.equipment ?? "barbell",
        topWeightKg: topWeight,
        sets,
      };
    });

    const durationMinutes =
      sess.completedAt && sess.startedAt
        ? Math.max(1, Math.round((sess.completedAt.getTime() - sess.startedAt.getTime()) / 60000))
        : null;

    result.push({
      ...sess,
      planName: sess.planId ? planById.get(sess.planId)?.name ?? null : null,
      planVersionNumber: sess.planVersionId
        ? pvById.get(sess.planVersionId)?.versionNumber ?? null
        : null,
      durationMinutes,
      totalVolumeKg: Math.round(totalVolumeKg * 100) / 100,
      totalCompletedSets,
      exercises,
    });
  }

  return result;
}

export async function deleteHistoricalSession(db: AppDatabase, userId: string, sessionId: string) {
  const [sess] = await db
    .select()
    .from(schema.workoutSessions)
    .where(and(eq(schema.workoutSessions.id, sessionId), eq(schema.workoutSessions.userId, userId)))
    .limit(1);

  if (!sess) {
    throw new ApiError(404, "Workout session not found", "SESSION_NOT_FOUND");
  }

  const seRows = await db
    .select({ exerciseId: schema.sessionExercises.exerciseId })
    .from(schema.sessionExercises)
    .where(eq(schema.sessionExercises.sessionId, sessionId));

  const affectedExIds = Array.from(
    new Set(seRows.map((s) => s.exerciseId).filter((id): id is string => id !== null))
  );

  await db.delete(schema.workoutSessions).where(eq(schema.workoutSessions.id, sessionId));

  if (affectedExIds.length > 0) {
    await recalculatePersonalRecords(db, userId, affectedExIds);
  }

  return { deleted: true, id: sessionId };
}
