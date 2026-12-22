import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { schema, type AppDatabase } from "@/db";
import { ApiError } from "@/lib/api-helpers";

export const PlanSetInputSchema = z.object({
  setOrder: z.number().int().min(1),
  targetReps: z.number().int().min(1).max(200),
  targetWeight: z.number().min(0).max(2000).nullable().optional(),
  targetRir: z.number().min(0).max(10).nullable().optional(),
  isWarmup: z.boolean().optional().default(false),
  setType: z.enum(["working", "warmup", "drop", "superset", "failure"]).optional().default("working"),
});

export const PlanExerciseInputSchema = z.object({
  exerciseId: z.string().uuid(),
  sequenceOrder: z.number().int().min(1),
  plannedSets: z.number().int().min(1).max(30),
  minReps: z.number().int().min(1).max(200),
  maxReps: z.number().int().min(1).max(200),
  targetWeight: z.number().min(0).max(2000).nullable().optional(),
  restSeconds: z.number().int().min(0).max(900).nullable().optional().default(120),
  tempo: z.string().max(30).optional().default(""),
  notes: z.string().max(1000).optional().default(""),
  customSets: z.array(PlanSetInputSchema).optional(),
});

export const PlanDayInputSchema = z.object({
  dayName: z.string().min(1).max(120),
  sequenceOrder: z.number().int().min(1),
  dayType: z.enum(["training", "rest"]).default("training"),
  description: z.string().max(1000).optional().default(""),
  estimatedMinutes: z.number().int().min(0).max(480).nullable().optional(),
  exercises: z.array(PlanExerciseInputSchema).default([]),
});

export const UpsertPlanInputSchema = z.object({
  name: z.string().min(2).max(160),
  description: z.string().max(2000).optional().default(""),
  goal: z.string().min(1).max(60).optional().default("strength_and_size"),
  experienceLevel: z.string().min(1).max(40).optional().default("intermediate"),
  scheduleType: z.enum(["weekly", "sequential", "custom"]).optional().default("weekly"),
  status: z.enum(["draft", "active", "paused", "completed", "archived"]).optional().default("draft"),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  changeSummary: z.string().max(500).optional(),
  days: z.array(PlanDayInputSchema).min(1),
});

export type UpsertPlanInput = z.infer<typeof UpsertPlanInputSchema>;

async function loadVersionStructure(db: AppDatabase, versionId: string) {
  const days = await db
    .select()
    .from(schema.planDays)
    .where(eq(schema.planDays.planVersionId, versionId));
  days.sort((a, b) => a.sequenceOrder - b.sequenceOrder);

  const dayIds = days.map((d) => d.id);
  const planExRows =
    dayIds.length > 0
      ? await db
          .select({
            id: schema.planExercises.id,
            planDayId: schema.planExercises.planDayId,
            exerciseId: schema.planExercises.exerciseId,
            sequenceOrder: schema.planExercises.sequenceOrder,
            plannedSets: schema.planExercises.plannedSets,
            minReps: schema.planExercises.minReps,
            maxReps: schema.planExercises.maxReps,
            targetWeight: schema.planExercises.targetWeight,
            restSeconds: schema.planExercises.restSeconds,
            tempo: schema.planExercises.tempo,
            notes: schema.planExercises.notes,
            exerciseName: schema.exercises.name,
            equipment: schema.exercises.equipment,
            movementPattern: schema.exercises.movementPattern,
            imageUrl: schema.exercises.imageUrl,
          })
          .from(schema.planExercises)
          .innerJoin(schema.exercises, eq(schema.planExercises.exerciseId, schema.exercises.id))
          .where(inArray(schema.planExercises.planDayId, dayIds))
      : [];

  planExRows.sort((a, b) => a.sequenceOrder - b.sequenceOrder);

  const peIds = planExRows.map((pe) => pe.id);
  const customSetRows =
    peIds.length > 0
      ? await db
          .select()
          .from(schema.planExerciseSets)
          .where(inArray(schema.planExerciseSets.planExerciseId, peIds))
      : [];
  customSetRows.sort((a, b) => a.setOrder - b.setOrder);

  // Load primary muscle per exercise for muscle coverage summary
  const exIds = Array.from(new Set(planExRows.map((pe) => pe.exerciseId)));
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

  const musclesByExercise = new Map<string, typeof exMuscleRows>();
  for (const row of exMuscleRows) {
    const arr = musclesByExercise.get(row.exerciseId) ?? [];
    arr.push(row);
    musclesByExercise.set(row.exerciseId, arr);
  }

  const setsByPlanExercise = new Map<string, typeof customSetRows>();
  for (const cs of customSetRows) {
    const arr = setsByPlanExercise.get(cs.planExerciseId) ?? [];
    arr.push(cs);
    setsByPlanExercise.set(cs.planExerciseId, arr);
  }

  return days.map((day) => ({
    ...day,
    exercises: planExRows
      .filter((pe) => pe.planDayId === day.id)
      .map((pe) => ({
        ...pe,
        targetWeight: pe.targetWeight !== null ? Number(pe.targetWeight) : null,
        muscles: musclesByExercise.get(pe.exerciseId) ?? [],
        customSets: (setsByPlanExercise.get(pe.id) ?? []).map((cs) => ({
          ...cs,
          targetWeight: cs.targetWeight !== null ? Number(cs.targetWeight) : null,
          targetRir: cs.targetRir !== null ? Number(cs.targetRir) : null,
        })),
      })),
  }));
}

export async function listUserPlans(db: AppDatabase, userId: string) {
  const plans = await db
    .select()
    .from(schema.workoutPlans)
    .where(eq(schema.workoutPlans.userId, userId))
    .orderBy(desc(schema.workoutPlans.updatedAt));

  const enriched = [];
  for (const plan of plans) {
    const versions = await db
      .select()
      .from(schema.workoutPlanVersions)
      .where(eq(schema.workoutPlanVersions.planId, plan.id))
      .orderBy(desc(schema.workoutPlanVersions.versionNumber));

    const currentVersion =
      versions.find((v) => v.id === plan.currentVersionId) ?? versions[0] ?? null;
    const days = currentVersion ? await loadVersionStructure(db, currentVersion.id) : [];

    const totalTrainingDays = days.filter((d) => d.dayType === "training").length;
    const totalRestDays = days.filter((d) => d.dayType === "rest").length;
    const totalWorkingSets = days.reduce(
      (acc, d) => acc + d.exercises.reduce((s, ex) => s + ex.plannedSets, 0),
      0
    );

    enriched.push({
      ...plan,
      currentVersionNumber: currentVersion?.versionNumber ?? 1,
      versionCount: versions.length,
      totalTrainingDays,
      totalRestDays,
      totalWorkingSets,
      days,
    });
  }

  return enriched;
}

export async function getPlanDetail(db: AppDatabase, userId: string, planId: string) {
  const [plan] = await db
    .select()
    .from(schema.workoutPlans)
    .where(and(eq(schema.workoutPlans.id, planId), eq(schema.workoutPlans.userId, userId)))
    .limit(1);

  if (!plan) {
    throw new ApiError(404, "Workout plan not found", "PLAN_NOT_FOUND");
  }

  const versions = await db
    .select()
    .from(schema.workoutPlanVersions)
    .where(eq(schema.workoutPlanVersions.planId, plan.id))
    .orderBy(desc(schema.workoutPlanVersions.versionNumber));

  const currentVersion =
    versions.find((v) => v.id === plan.currentVersionId) ?? versions[0] ?? null;

  const days = currentVersion ? await loadVersionStructure(db, currentVersion.id) : [];

  return {
    ...plan,
    currentVersion,
    versions,
    days,
  };
}

async function insertVersionDaysAndExercises(
  tx: AppDatabase,
  versionId: string,
  days: UpsertPlanInput["days"]
) {
  for (let dIdx = 0; dIdx < days.length; dIdx++) {
    const day = days[dIdx];
    const [insertedDay] = await tx
      .insert(schema.planDays)
      .values({
        planVersionId: versionId,
        dayName: day.dayName,
        sequenceOrder: day.sequenceOrder ?? dIdx + 1,
        dayType: day.dayType,
        description: day.description ?? "",
        estimatedMinutes: day.estimatedMinutes ?? null,
      })
      .returning();

    if (day.dayType === "rest") continue;

    for (let eIdx = 0; eIdx < day.exercises.length; eIdx++) {
      const ex = day.exercises[eIdx];
      const minReps = Math.min(ex.minReps, ex.maxReps);
      const maxReps = Math.max(ex.minReps, ex.maxReps);

      const [insertedPe] = await tx
        .insert(schema.planExercises)
        .values({
          planDayId: insertedDay.id,
          exerciseId: ex.exerciseId,
          sequenceOrder: ex.sequenceOrder ?? eIdx + 1,
          plannedSets: ex.plannedSets,
          minReps,
          maxReps,
          targetWeight:
            ex.targetWeight !== null && ex.targetWeight !== undefined
              ? String(ex.targetWeight)
              : null,
          restSeconds: ex.restSeconds ?? 120,
          tempo: ex.tempo ?? "",
          notes: ex.notes ?? "",
        })
        .returning();

      if (ex.customSets && ex.customSets.length > 0) {
        for (const cs of ex.customSets) {
          await tx.insert(schema.planExerciseSets).values({
            planExerciseId: insertedPe.id,
            setOrder: cs.setOrder,
            targetReps: cs.targetReps,
            targetWeight:
              cs.targetWeight !== null && cs.targetWeight !== undefined
                ? String(cs.targetWeight)
                : null,
            targetRir:
              cs.targetRir !== null && cs.targetRir !== undefined ? String(cs.targetRir) : null,
            isWarmup: cs.isWarmup ?? false,
            setType: cs.setType ?? "working",
          });
        }
      }
    }
  }
}

export async function createPlan(db: AppDatabase, userId: string, input: UpsertPlanInput) {
  const planId = await db.transaction(async (tx) => {
    if (input.status === "active") {
      await tx
        .update(schema.workoutPlans)
        .set({ status: "paused", updatedAt: new Date() })
        .where(
          and(eq(schema.workoutPlans.userId, userId), eq(schema.workoutPlans.status, "active"))
        );
    }

    const [plan] = await tx
      .insert(schema.workoutPlans)
      .values({
        userId,
        name: input.name,
        description: input.description ?? "",
        goal: input.goal ?? "strength_and_size",
        experienceLevel: input.experienceLevel ?? "intermediate",
        scheduleType: input.scheduleType ?? "weekly",
        status: input.status ?? "draft",
        startDate: input.startDate ?? null,
        endDate: input.endDate ?? null,
      })
      .returning();

    const [version] = await tx
      .insert(schema.workoutPlanVersions)
      .values({
        planId: plan.id,
        versionNumber: 1,
        name: `v1 — ${input.name}`,
        changeSummary: input.changeSummary || "Initial version",
      })
      .returning();

    await tx
      .update(schema.workoutPlans)
      .set({ currentVersionId: version.id })
      .where(eq(schema.workoutPlans.id, plan.id));

    await insertVersionDaysAndExercises(tx as unknown as AppDatabase, version.id, input.days);
    return plan.id;
  });

  return getPlanDetail(db, userId, planId);
}

/**
 * Updates a workout plan by creating a brand-new immutable version row.
 * Historical workout sessions remain linked to the older version_id and are never mutated.
 */
export async function updatePlanWithNewVersion(
  db: AppDatabase,
  userId: string,
  planId: string,
  input: UpsertPlanInput
) {
  const [existing] = await db
    .select()
    .from(schema.workoutPlans)
    .where(and(eq(schema.workoutPlans.id, planId), eq(schema.workoutPlans.userId, userId)))
    .limit(1);

  if (!existing) {
    throw new ApiError(404, "Workout plan not found", "PLAN_NOT_FOUND");
  }

  await db.transaction(async (tx) => {
    const versions = await tx
      .select()
      .from(schema.workoutPlanVersions)
      .where(eq(schema.workoutPlanVersions.planId, planId))
      .orderBy(desc(schema.workoutPlanVersions.versionNumber));

    const nextVersionNumber = (versions[0]?.versionNumber ?? 0) + 1;

    if (input.status === "active" && existing.status !== "active") {
      await tx
        .update(schema.workoutPlans)
        .set({ status: "paused", updatedAt: new Date() })
        .where(
          and(eq(schema.workoutPlans.userId, userId), eq(schema.workoutPlans.status, "active"))
        );
    }

    const [newVersion] = await tx
      .insert(schema.workoutPlanVersions)
      .values({
        planId,
        versionNumber: nextVersionNumber,
        name: `v${nextVersionNumber} — ${input.name}`,
        changeSummary:
          input.changeSummary || `Updated plan structure (version ${nextVersionNumber})`,
      })
      .returning();

    await insertVersionDaysAndExercises(tx as unknown as AppDatabase, newVersion.id, input.days);

    await tx
      .update(schema.workoutPlans)
      .set({
        name: input.name,
        description: input.description ?? existing.description,
        goal: input.goal ?? existing.goal,
        experienceLevel: input.experienceLevel ?? existing.experienceLevel,
        scheduleType: input.scheduleType ?? existing.scheduleType,
        status: input.status ?? existing.status,
        startDate: input.startDate !== undefined ? input.startDate : existing.startDate,
        endDate: input.endDate !== undefined ? input.endDate : existing.endDate,
        currentVersionId: newVersion.id,
        updatedAt: new Date(),
      })
      .where(eq(schema.workoutPlans.id, planId));
  });

  return getPlanDetail(db, userId, planId);
}

export async function activatePlan(db: AppDatabase, userId: string, planId: string) {
  const [existing] = await db
    .select()
    .from(schema.workoutPlans)
    .where(and(eq(schema.workoutPlans.id, planId), eq(schema.workoutPlans.userId, userId)))
    .limit(1);

  if (!existing) {
    throw new ApiError(404, "Workout plan not found", "PLAN_NOT_FOUND");
  }

  await db.transaction(async (tx) => {
    await tx
      .update(schema.workoutPlans)
      .set({ status: "paused", updatedAt: new Date() })
      .where(
        and(eq(schema.workoutPlans.userId, userId), eq(schema.workoutPlans.status, "active"))
      );

    await tx
      .update(schema.workoutPlans)
      .set({ status: "active", updatedAt: new Date() })
      .where(eq(schema.workoutPlans.id, planId));
  });

  return getPlanDetail(db, userId, planId);
}

export async function duplicatePlan(db: AppDatabase, userId: string, planId: string) {
  const source = await getPlanDetail(db, userId, planId);

  return createPlan(db, userId, {
    name: `${source.name} (Copy)`,
    description: source.description,
    goal: source.goal,
    experienceLevel: source.experienceLevel,
    scheduleType: (source.scheduleType as "weekly" | "sequential" | "custom") ?? "weekly",
    status: "draft",
    startDate: null,
    endDate: null,
    changeSummary: `Duplicated from "${source.name}"`,
    days: source.days.map((d) => ({
      dayName: d.dayName,
      sequenceOrder: d.sequenceOrder,
      dayType: (d.dayType as "training" | "rest") ?? "training",
      description: d.description,
      estimatedMinutes: d.estimatedMinutes,
      exercises: d.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        sequenceOrder: e.sequenceOrder,
        plannedSets: e.plannedSets,
        minReps: e.minReps,
        maxReps: e.maxReps,
        targetWeight: e.targetWeight,
        restSeconds: e.restSeconds ?? 120,
        tempo: e.tempo ?? "",
        notes: e.notes ?? "",
        customSets: e.customSets.map((cs) => ({
          setOrder: cs.setOrder,
          targetReps: cs.targetReps,
          targetWeight: cs.targetWeight,
          targetRir: cs.targetRir,
          isWarmup: cs.isWarmup,
          setType:
            (cs.setType as "working" | "warmup" | "drop" | "superset" | "failure") ?? "working",
        })),
      })),
    })),
  });
}

export async function deletePlan(db: AppDatabase, userId: string, planId: string) {
  const [existing] = await db
    .select()
    .from(schema.workoutPlans)
    .where(and(eq(schema.workoutPlans.id, planId), eq(schema.workoutPlans.userId, userId)))
    .limit(1);

  if (!existing) {
    throw new ApiError(404, "Workout plan not found", "PLAN_NOT_FOUND");
  }

  await db.delete(schema.workoutPlans).where(eq(schema.workoutPlans.id, planId));
  return { deleted: true, id: planId };
}
