import { and, eq, inArray } from "drizzle-orm";
import { schema, type AppDatabase } from "@/db";
import { computePersonalRecords, type ComputedPR } from "@/lib/fitness-math";

export interface NewlyAchievedPR {
  exerciseId: string;
  exerciseName: string;
  recordType: string;
  value: number;
  previousValue: number | null;
  contextValue: string;
}

/**
 * Recomputes personal records from all completed workout sessions & completed working sets
 * for the given user (optionally scoped to specific exerciseIds).
 * Guarantees historical accuracy after session completion, historical edits, or deletions.
 */
export async function recalculatePersonalRecords(
  db: AppDatabase,
  userId: string,
  exerciseIdsFilter?: string[]
): Promise<ComputedPR[]> {
  const rows = await db
    .select({
      setId: schema.workoutSets.id,
      weightKg: schema.workoutSets.weightKg,
      reps: schema.workoutSets.reps,
      completed: schema.workoutSets.completed,
      isWarmup: schema.workoutSets.isWarmup,
      exerciseId: schema.sessionExercises.exerciseId,
      sessionId: schema.workoutSessions.id,
      completedAt: schema.workoutSessions.completedAt,
      startedAt: schema.workoutSessions.startedAt,
    })
    .from(schema.workoutSets)
    .innerJoin(
      schema.sessionExercises,
      eq(schema.workoutSets.sessionExerciseId, schema.sessionExercises.id)
    )
    .innerJoin(
      schema.workoutSessions,
      eq(schema.sessionExercises.sessionId, schema.workoutSessions.id)
    )
    .where(
      and(
        eq(schema.workoutSessions.userId, userId),
        eq(schema.workoutSessions.status, "completed"),
        eq(schema.workoutSets.completed, true),
        eq(schema.workoutSets.isWarmup, false)
      )
    );

  const filtered = rows.filter(
    (r) =>
      r.exerciseId !== null &&
      (!exerciseIdsFilter || exerciseIdsFilter.includes(r.exerciseId))
  );

  const computed = computePersonalRecords(
    filtered.map((r) => ({
      id: r.setId,
      exerciseId: r.exerciseId!,
      sessionId: r.sessionId,
      achievedAt: r.completedAt ?? r.startedAt,
      weightKg: r.weightKg !== null ? Number(r.weightKg) : null,
      reps: r.reps,
      completed: r.completed,
      isWarmup: r.isWarmup,
    }))
  );

  if (exerciseIdsFilter && exerciseIdsFilter.length > 0) {
    await db
      .delete(schema.personalRecords)
      .where(
        and(
          eq(schema.personalRecords.userId, userId),
          inArray(schema.personalRecords.exerciseId, exerciseIdsFilter)
        )
      );
  } else {
    await db.delete(schema.personalRecords).where(eq(schema.personalRecords.userId, userId));
  }

  for (const pr of computed) {
    await db.insert(schema.personalRecords).values({
      userId,
      exerciseId: pr.exerciseId,
      recordType: pr.recordType,
      value: String(pr.value),
      contextValue: pr.contextValue,
      achievedAt: pr.achievedAt,
      sourceSetId: pr.sourceSetId,
      sessionId: pr.sessionId,
    });
  }

  return computed;
}

export async function getUserPersonalRecords(db: AppDatabase, userId: string) {
  const prs = await db
    .select({
      id: schema.personalRecords.id,
      exerciseId: schema.personalRecords.exerciseId,
      exerciseName: schema.exercises.name,
      equipment: schema.exercises.equipment,
      recordType: schema.personalRecords.recordType,
      value: schema.personalRecords.value,
      contextValue: schema.personalRecords.contextValue,
      achievedAt: schema.personalRecords.achievedAt,
      sessionId: schema.personalRecords.sessionId,
    })
    .from(schema.personalRecords)
    .innerJoin(schema.exercises, eq(schema.personalRecords.exerciseId, schema.exercises.id))
    .where(eq(schema.personalRecords.userId, userId));

  return prs.map((r) => ({
    ...r,
    value: Number(r.value),
  }));
}
