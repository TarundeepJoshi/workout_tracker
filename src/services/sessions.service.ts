import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { schema, type AppDatabase } from "@/db";
import { ApiError } from "@/lib/api-helpers";
import { recalculatePersonalRecords } from "./records.service";
import { calculateEstimated1RM, calculateSetVolume, type BodyweightLoadMode } from "@/lib/fitness-math";

export async function startWorkoutSession(
  db: AppDatabase,
  userId: string,
  input: {
    planId: string;
    planDayId: string;
    sessionName?: string;
    clientKey?: string;
  }
) {
  if (input.clientKey) {
    const [existingByKey] = await db
      .select()
      .from(schema.workoutSessions)
      .where(
        and(
          eq(schema.workoutSessions.userId, userId),
          eq(schema.workoutSessions.clientKey, input.clientKey)
        )
      )
      .limit(1);
    if (existingByKey) {
      return getSessionDetail(db, userId, existingByKey.id);
    }
  }

  const [plan] = await db
    .select()
    .from(schema.workoutPlans)
    .where(and(eq(schema.workoutPlans.id, input.planId), eq(schema.workoutPlans.userId, userId)))
    .limit(1);

  if (!plan || !plan.currentVersionId) {
    throw new ApiError(404, "Workout plan not found", "PLAN_NOT_FOUND");
  }

  const [planDay] = await db
    .select()
    .from(schema.planDays)
    .where(
      and(
        eq(schema.planDays.id, input.planDayId),
        eq(schema.planDays.planVersionId, plan.currentVersionId)
      )
    )
    .limit(1);

  if (!planDay) {
    throw new ApiError(404, "Training day not found in current plan version", "DAY_NOT_FOUND");
  }

  const planExercises = await db
    .select({
      id: schema.planExercises.id,
      exerciseId: schema.planExercises.exerciseId,
      sequenceOrder: schema.planExercises.sequenceOrder,
      plannedSets: schema.planExercises.plannedSets,
      minReps: schema.planExercises.minReps,
      maxReps: schema.planExercises.maxReps,
      restSeconds: schema.planExercises.restSeconds,
      notes: schema.planExercises.notes,
      exerciseName: schema.exercises.name,
    })
    .from(schema.planExercises)
    .innerJoin(schema.exercises, eq(schema.planExercises.exerciseId, schema.exercises.id))
    .where(eq(schema.planExercises.planDayId, planDay.id));

  planExercises.sort((a, b) => a.sequenceOrder - b.sequenceOrder);

  const peIds = planExercises.map((p) => p.id);
  const customPlanSets =
    peIds.length > 0
      ? await db
          .select()
          .from(schema.planExerciseSets)
          .where(inArray(schema.planExerciseSets.planExerciseId, peIds))
      : [];
  customPlanSets.sort((a, b) => a.setOrder - b.setOrder);

  const sessionId = await db.transaction(async (tx) => {
    const [session] = await tx
      .insert(schema.workoutSessions)
      .values({
        userId,
        planId: plan.id,
        planVersionId: plan.currentVersionId,
        planDayId: planDay.id,
        sessionName: input.sessionName || planDay.dayName,
        status: "in_progress",
        clientKey: input.clientKey ?? null,
      })
      .returning();

    for (const pe of planExercises) {
      const [se] = await tx
        .insert(schema.sessionExercises)
        .values({
          sessionId: session.id,
          sourcePlanExerciseId: pe.id,
          exerciseId: pe.exerciseId,
          exerciseNameSnapshot: pe.exerciseName,
          sequenceOrder: pe.sequenceOrder,
          plannedSetsSnapshot: pe.plannedSets,
          minRepsSnapshot: pe.minReps,
          maxRepsSnapshot: pe.maxReps,
          restSecondsSnapshot: pe.restSeconds ?? 120,
          status: "pending",
          notes: pe.notes ?? "",
        })
        .returning();

      const customForPe = customPlanSets.filter((cs) => cs.planExerciseId === pe.id);
      const totalRows = Math.max(pe.plannedSets, customForPe.length);

      // Generate fresh empty actual performance rows — NEVER pre-fill actuals from previous workouts
      for (let idx = 0; idx < totalRows; idx++) {
        const cs = customForPe[idx];
        await tx.insert(schema.workoutSets).values({
          sessionExerciseId: se.id,
          setNumber: idx + 1,
          weightKg: null,
          reps: null,
          rir: null,
          rpe: null,
          restSeconds: pe.restSeconds ?? 120,
          isWarmup: cs?.isWarmup ?? false,
          completed: false,
        });
      }
    }

    return session.id;
  });

  return getSessionDetail(db, userId, sessionId);
}

export async function getActiveSession(db: AppDatabase, userId: string) {
  const [active] = await db
    .select()
    .from(schema.workoutSessions)
    .where(
      and(
        eq(schema.workoutSessions.userId, userId),
        eq(schema.workoutSessions.status, "in_progress")
      )
    )
    .orderBy(desc(schema.workoutSessions.startedAt))
    .limit(1);

  if (!active) return null;
  return getSessionDetail(db, userId, active.id);
}

export async function getSessionDetail(db: AppDatabase, userId: string, sessionId: string) {
  const [session] = await db
    .select()
    .from(schema.workoutSessions)
    .where(
      and(eq(schema.workoutSessions.id, sessionId), eq(schema.workoutSessions.userId, userId))
    )
    .limit(1);

  if (!session) {
    throw new ApiError(404, "Workout session not found", "SESSION_NOT_FOUND");
  }

  const [profile] = await db
    .select()
    .from(schema.userProfiles)
    .where(eq(schema.userProfiles.userId, userId))
    .limit(1);

  const userWeightKg = profile?.weightKg ? Number(profile.weightKg) : null;
  const bwMode = (profile?.bodyweightLoadMode as BodyweightLoadMode) ?? "added_load";

  const seRows = await db
    .select()
    .from(schema.sessionExercises)
    .where(eq(schema.sessionExercises.sessionId, session.id));
  seRows.sort((a, b) => a.sequenceOrder - b.sequenceOrder);

  const seIds = seRows.map((se) => se.id);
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

  const exDetails =
    exIds.length > 0
      ? await db.select().from(schema.exercises).where(inArray(schema.exercises.id, exIds))
      : [];
  const exById = new Map(exDetails.map((e) => [e.id, e]));

  const exMuscleRows =
    exIds.length > 0
      ? await db
          .select({
            exerciseId: schema.exerciseMuscles.exerciseId,
            role: schema.exerciseMuscles.role,
            headFocus: schema.exerciseMuscles.headFocus,
            muscleName: schema.muscleGroups.name,
            muscleSlug: schema.muscleGroups.slug,
          })
          .from(schema.exerciseMuscles)
          .innerJoin(
            schema.muscleGroups,
            eq(schema.exerciseMuscles.muscleGroupId, schema.muscleGroups.id)
          )
          .where(inArray(schema.exerciseMuscles.exerciseId, exIds))
      : [];

  // Load Personal Records & previous completed performance per exercise
  const prRows =
    exIds.length > 0
      ? await db
          .select()
          .from(schema.personalRecords)
          .where(
            and(
              eq(schema.personalRecords.userId, userId),
              inArray(schema.personalRecords.exerciseId, exIds)
            )
          )
      : [];

  // Query prior completed sets for these exercises (excluding current session)
  const priorSetsRaw =
    exIds.length > 0
      ? await db
          .select({
            sessionId: schema.workoutSessions.id,
            completedAt: schema.workoutSessions.completedAt,
            startedAt: schema.workoutSessions.startedAt,
            exerciseId: schema.sessionExercises.exerciseId,
            setNumber: schema.workoutSets.setNumber,
            weightKg: schema.workoutSets.weightKg,
            reps: schema.workoutSets.reps,
            isWarmup: schema.workoutSets.isWarmup,
            completed: schema.workoutSets.completed,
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
              ne(schema.workoutSessions.id, session.id),
              inArray(schema.sessionExercises.exerciseId, exIds),
              eq(schema.workoutSets.completed, true)
            )
          )
          .orderBy(desc(schema.workoutSessions.completedAt), desc(schema.workoutSessions.startedAt))
      : [];

  const previousByExercise = new Map<
    string,
    {
      date: Date;
      sets: Array<{ setNumber: number; weightKg: number | null; reps: number | null }>;
      totalVolume: number;
      bestSetWeight: number;
      bestSetReps: number;
    }
  >();

  for (const row of priorSetsRaw) {
    if (!row.exerciseId || row.isWarmup) continue;
    const existing = previousByExercise.get(row.exerciseId);
    if (!existing) {
      const w = row.weightKg !== null ? Number(row.weightKg) : null;
      const r = row.reps;
      previousByExercise.set(row.exerciseId, {
        date: row.completedAt ?? row.startedAt,
        sets: [{ setNumber: row.setNumber, weightKg: w, reps: r }],
        totalVolume: (w ?? 0) * (r ?? 0),
        bestSetWeight: w ?? 0,
        bestSetReps: r ?? 0,
      });
    } else if (
      (row.completedAt ?? row.startedAt).getTime() === existing.date.getTime()
    ) {
      const w = row.weightKg !== null ? Number(row.weightKg) : null;
      const r = row.reps;
      existing.sets.push({ setNumber: row.setNumber, weightKg: w, reps: r });
      existing.totalVolume = Math.round((existing.totalVolume + (w ?? 0) * (r ?? 0)) * 100) / 100;
      if ((w ?? 0) > existing.bestSetWeight || ((w ?? 0) === existing.bestSetWeight && (r ?? 0) > existing.bestSetReps)) {
        existing.bestSetWeight = w ?? 0;
        existing.bestSetReps = r ?? 0;
      }
    }
  }

  for (const prev of previousByExercise.values()) {
    prev.sets.sort((a, b) => a.setNumber - b.setNumber);
  }

  let planName: string | null = null;
  let planVersionNumber: number | null = null;
  if (session.planId) {
    const [p] = await db
      .select({ name: schema.workoutPlans.name })
      .from(schema.workoutPlans)
      .where(eq(schema.workoutPlans.id, session.planId))
      .limit(1);
    planName = p?.name ?? null;
  }
  if (session.planVersionId) {
    const [pv] = await db
      .select({ versionNumber: schema.workoutPlanVersions.versionNumber })
      .from(schema.workoutPlanVersions)
      .where(eq(schema.workoutPlanVersions.id, session.planVersionId))
      .limit(1);
    planVersionNumber = pv?.versionNumber ?? null;
  }

  let totalVolumeKg = 0;
  let totalCompletedSets = 0;

  const exercises = seRows.map((se) => {
    const exMeta = se.exerciseId ? exById.get(se.exerciseId) : undefined;
    const muscles = se.exerciseId
      ? exMuscleRows.filter((m) => m.exerciseId === se.exerciseId)
      : [];
    const sets = setRows
      .filter((s) => s.sessionExerciseId === se.id)
      .map((s) => {
        const weightKg = s.weightKg !== null ? Number(s.weightKg) : null;
        const setVol = calculateSetVolume({
          weightKg,
          reps: s.reps,
          completed: s.completed,
          isWarmup: s.isWarmup,
          equipment: exMeta?.equipment,
          userWeightKg,
          bodyweightLoadMode: bwMode,
        });
        if (s.completed && !s.isWarmup) {
          totalVolumeKg += setVol;
          totalCompletedSets += 1;
        }
        return {
          ...s,
          weightKg,
          rir: s.rir !== null ? Number(s.rir) : null,
          rpe: s.rpe !== null ? Number(s.rpe) : null,
          volumeKg: setVol,
          estimated1RM: s.completed && !s.isWarmup ? calculateEstimated1RM(weightKg, s.reps) : null,
        };
      });

    const prs = se.exerciseId
      ? prRows
          .filter((p) => p.exerciseId === se.exerciseId)
          .map((p) => ({ ...p, value: Number(p.value) }))
      : [];

    const previousPerformance = se.exerciseId
      ? previousByExercise.get(se.exerciseId) ?? null
      : null;

    return {
      ...se,
      equipment: exMeta?.equipment ?? "barbell",
      imageUrl: exMeta?.imageUrl ?? null,
      instructions: exMeta?.instructions ?? "",
      muscles,
      sets,
      personalRecords: prs,
      previousPerformance,
    };
  });

  return {
    ...session,
    planName,
    planVersionNumber,
    totalVolumeKg: Math.round(totalVolumeKg * 100) / 100,
    totalCompletedSets,
    exercises,
  };
}

export async function addSetToSessionExercise(
  db: AppDatabase,
  userId: string,
  sessionExerciseId: string,
  input: {
    weightKg?: number | null;
    reps?: number | null;
    rir?: number | null;
    rpe?: number | null;
    restSeconds?: number | null;
    isWarmup?: boolean;
    completed?: boolean;
    clientKey?: string;
  }
) {
  const [se] = await db
    .select({
      id: schema.sessionExercises.id,
      sessionId: schema.sessionExercises.sessionId,
      sessionUserId: schema.workoutSessions.userId,
    })
    .from(schema.sessionExercises)
    .innerJoin(schema.workoutSessions, eq(schema.sessionExercises.sessionId, schema.workoutSessions.id))
    .where(eq(schema.sessionExercises.id, sessionExerciseId))
    .limit(1);

  if (!se || se.sessionUserId !== userId) {
    throw new ApiError(404, "Session exercise not found", "SESSION_EXERCISE_NOT_FOUND");
  }

  if (input.clientKey) {
    const [existing] = await db
      .select()
      .from(schema.workoutSets)
      .where(
        and(
          eq(schema.workoutSets.sessionExerciseId, sessionExerciseId),
          eq(schema.workoutSets.clientKey, input.clientKey)
        )
      )
      .limit(1);
    if (existing) {
      return existing;
    }
  }

  const currentSets = await db
    .select()
    .from(schema.workoutSets)
    .where(eq(schema.workoutSets.sessionExerciseId, sessionExerciseId));

  const nextNum =
    currentSets.length > 0 ? Math.max(...currentSets.map((s) => s.setNumber)) + 1 : 1;

  const [createdSet] = await db
    .insert(schema.workoutSets)
    .values({
      sessionExerciseId,
      setNumber: nextNum,
      weightKg:
        input.weightKg !== null && input.weightKg !== undefined ? String(input.weightKg) : null,
      reps: input.reps ?? null,
      rir: input.rir !== null && input.rir !== undefined ? String(input.rir) : null,
      rpe: input.rpe !== null && input.rpe !== undefined ? String(input.rpe) : null,
      restSeconds: input.restSeconds ?? null,
      isWarmup: input.isWarmup ?? false,
      completed: input.completed ?? false,
      clientKey: input.clientKey ?? null,
    })
    .returning();

  await db
    .update(schema.workoutSessions)
    .set({ updatedAt: new Date() })
    .where(eq(schema.workoutSessions.id, se.sessionId));

  return createdSet;
}

export async function updateWorkoutSet(
  db: AppDatabase,
  userId: string,
  setId: string,
  input: {
    weightKg?: number | null;
    reps?: number | null;
    rir?: number | null;
    rpe?: number | null;
    restSeconds?: number | null;
    isWarmup?: boolean;
    completed?: boolean;
  }
) {
  const [row] = await db
    .select({
      setId: schema.workoutSets.id,
      sessionExerciseId: schema.workoutSets.sessionExerciseId,
      exerciseId: schema.sessionExercises.exerciseId,
      sessionId: schema.workoutSessions.id,
      sessionStatus: schema.workoutSessions.status,
      sessionUserId: schema.workoutSessions.userId,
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
    .where(eq(schema.workoutSets.id, setId))
    .limit(1);

  if (!row || row.sessionUserId !== userId) {
    throw new ApiError(404, "Workout set not found", "SET_NOT_FOUND");
  }

  const updateValues: Record<string, unknown> = { updatedAt: new Date() };
  if (input.weightKg !== undefined) {
    updateValues.weightKg = input.weightKg !== null ? String(input.weightKg) : null;
  }
  if (input.reps !== undefined) updateValues.reps = input.reps;
  if (input.rir !== undefined) updateValues.rir = input.rir !== null ? String(input.rir) : null;
  if (input.rpe !== undefined) updateValues.rpe = input.rpe !== null ? String(input.rpe) : null;
  if (input.restSeconds !== undefined) updateValues.restSeconds = input.restSeconds;
  if (input.isWarmup !== undefined) updateValues.isWarmup = input.isWarmup;
  if (input.completed !== undefined) updateValues.completed = input.completed;

  const [updated] = await db
    .update(schema.workoutSets)
    .set(updateValues)
    .where(eq(schema.workoutSets.id, setId))
    .returning();

  await db
    .update(schema.workoutSessions)
    .set({ updatedAt: new Date() })
    .where(eq(schema.workoutSessions.id, row.sessionId));

  // If editing a previously completed historical session, immediately recalculate PRs!
  if (row.sessionStatus === "completed" && row.exerciseId) {
    await recalculatePersonalRecords(db, userId, [row.exerciseId]);
  }

  return {
    ...updated,
    weightKg: updated.weightKg !== null ? Number(updated.weightKg) : null,
    rir: updated.rir !== null ? Number(updated.rir) : null,
    rpe: updated.rpe !== null ? Number(updated.rpe) : null,
  };
}

export async function deleteWorkoutSet(db: AppDatabase, userId: string, setId: string) {
  const [row] = await db
    .select({
      setId: schema.workoutSets.id,
      exerciseId: schema.sessionExercises.exerciseId,
      sessionStatus: schema.workoutSessions.status,
      sessionUserId: schema.workoutSessions.userId,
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
    .where(eq(schema.workoutSets.id, setId))
    .limit(1);

  if (!row || row.sessionUserId !== userId) {
    throw new ApiError(404, "Workout set not found", "SET_NOT_FOUND");
  }

  await db.delete(schema.workoutSets).where(eq(schema.workoutSets.id, setId));

  if (row.sessionStatus === "completed" && row.exerciseId) {
    await recalculatePersonalRecords(db, userId, [row.exerciseId]);
  }

  return { deleted: true, id: setId };
}

export async function completeWorkoutSession(
  db: AppDatabase,
  userId: string,
  sessionId: string,
  notes?: string
) {
  const [session] = await db
    .select()
    .from(schema.workoutSessions)
    .where(
      and(eq(schema.workoutSessions.id, sessionId), eq(schema.workoutSessions.userId, userId))
    )
    .limit(1);

  if (!session) {
    throw new ApiError(404, "Workout session not found", "SESSION_NOT_FOUND");
  }

  const seRows = await db
    .select()
    .from(schema.sessionExercises)
    .where(eq(schema.sessionExercises.sessionId, session.id));

  const exIds = Array.from(
    new Set(seRows.map((s) => s.exerciseId).filter((id): id is string => id !== null))
  );

  // Snapshot existing PR values before recalculation so we can report newly broken PRs!
  const beforePrs =
    exIds.length > 0
      ? await db
          .select()
          .from(schema.personalRecords)
          .where(
            and(
              eq(schema.personalRecords.userId, userId),
              inArray(schema.personalRecords.exerciseId, exIds)
            )
          )
      : [];

  const beforeMap = new Map(
    beforePrs.map((p) => [`${p.exerciseId}:${p.recordType}`, Number(p.value)])
  );

  const completedAt = session.completedAt ?? new Date();
  await db
    .update(schema.workoutSessions)
    .set({
      status: "completed",
      completedAt,
      notes: notes !== undefined ? notes : session.notes,
      updatedAt: new Date(),
    })
    .where(eq(schema.workoutSessions.id, session.id));

  // Mark exercise statuses based on completed sets
  const seIds = seRows.map((s) => s.id);
  const sets =
    seIds.length > 0
      ? await db
          .select()
          .from(schema.workoutSets)
          .where(inArray(schema.workoutSets.sessionExerciseId, seIds))
      : [];

  for (const se of seRows) {
    if (se.status === "skipped") continue;
    const completedCount = sets.filter(
      (s) => s.sessionExerciseId === se.id && s.completed
    ).length;
    await db
      .update(schema.sessionExercises)
      .set({ status: completedCount > 0 ? "completed" : "skipped" })
      .where(eq(schema.sessionExercises.id, se.id));
  }

  const afterPrs = await recalculatePersonalRecords(
    db,
    userId,
    exIds.length > 0 ? exIds : undefined
  );

  const exNameMap = new Map(seRows.map((s) => [s.exerciseId, s.exerciseNameSnapshot]));

  const newPersonalRecords = afterPrs
    .filter((pr) => {
      if (pr.sessionId !== session.id) return false;
      const prevVal = beforeMap.get(`${pr.exerciseId}:${pr.recordType}`);
      return prevVal === undefined || pr.value > prevVal;
    })
    .map((pr) => ({
      exerciseId: pr.exerciseId,
      exerciseName: exNameMap.get(pr.exerciseId) ?? "Exercise",
      recordType: pr.recordType,
      value: pr.value,
      previousValue: beforeMap.get(`${pr.exerciseId}:${pr.recordType}`) ?? null,
      contextValue: pr.contextValue,
    }));

  const detail = await getSessionDetail(db, userId, session.id);
  return {
    session: detail,
    newPersonalRecords,
  };
}

export async function abandonWorkoutSession(db: AppDatabase, userId: string, sessionId: string) {
  const [session] = await db
    .select()
    .from(schema.workoutSessions)
    .where(
      and(eq(schema.workoutSessions.id, sessionId), eq(schema.workoutSessions.userId, userId))
    )
    .limit(1);

  if (!session) {
    throw new ApiError(404, "Workout session not found", "SESSION_NOT_FOUND");
  }

  const [updated] = await db
    .update(schema.workoutSessions)
    .set({ status: "abandoned", updatedAt: new Date() })
    .where(eq(schema.workoutSessions.id, sessionId))
    .returning();

  return updated;
}
