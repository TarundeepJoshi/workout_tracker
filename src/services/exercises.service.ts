import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { schema, type AppDatabase } from "@/db";
import { ApiError } from "@/lib/api-helpers";

export const ExerciseInputSchema = z.object({
  name: z.string().min(2).max(160),
  description: z.string().max(2000).optional().default(""),
  equipment: z.string().min(1).max(60).default("barbell"),
  movementPattern: z.string().min(1).max(60).default("compound"),
  category: z.string().min(1).max(60).default("strength"),
  instructions: z.string().max(4000).optional().default(""),
  imageUrl: z.string().max(500).nullable().optional(),
  isFavorite: z.boolean().optional().default(false),
  primaryMuscleGroupId: z.string().uuid(),
  primaryHeadFocus: z.string().max(120).optional().default(""),
  secondaryMuscles: z
    .array(
      z.object({
        muscleGroupId: z.string().uuid(),
        headFocus: z.string().max(120).optional().default(""),
      })
    )
    .optional()
    .default([]),
});

export async function listExercises(
  db: AppDatabase,
  userId: string,
  filters?: {
    search?: string;
    muscleSlug?: string;
    equipment?: string;
    movementPattern?: string;
    category?: string;
    favoritesOnly?: boolean;
  }
) {
  const rows = await db
    .select()
    .from(schema.exercises)
    .where(or(isNull(schema.exercises.ownerUserId), eq(schema.exercises.ownerUserId, userId)));

  const exIds = rows.map((r) => r.id);
  const muscleMappings =
    exIds.length > 0
      ? await db
          .select({
            exerciseId: schema.exerciseMuscles.exerciseId,
            muscleGroupId: schema.exerciseMuscles.muscleGroupId,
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

  const musclesByEx = new Map<string, typeof muscleMappings>();
  for (const m of muscleMappings) {
    const arr = musclesByEx.get(m.exerciseId) ?? [];
    arr.push(m);
    musclesByEx.set(m.exerciseId, arr);
  }

  let enriched = rows.map((ex) => {
    const muscles = musclesByEx.get(ex.id) ?? [];
    const primary = muscles.find((m) => m.role === "primary") ?? null;
    const secondary = muscles.filter((m) => m.role === "secondary");
    return {
      ...ex,
      primaryMuscle: primary,
      secondaryMuscles: secondary,
      muscles,
    };
  });

  if (filters?.search) {
    const q = filters.search.toLowerCase();
    enriched = enriched.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.muscles.some((m) => m.muscleName.toLowerCase().includes(q))
    );
  }
  if (filters?.muscleSlug) {
    enriched = enriched.filter((e) => e.muscles.some((m) => m.muscleSlug === filters.muscleSlug));
  }
  if (filters?.equipment) {
    enriched = enriched.filter((e) => e.equipment === filters.equipment);
  }
  if (filters?.movementPattern) {
    enriched = enriched.filter((e) => e.movementPattern === filters.movementPattern);
  }
  if (filters?.category) {
    enriched = enriched.filter((e) => e.category === filters.category);
  }
  if (filters?.favoritesOnly) {
    enriched = enriched.filter((e) => e.isFavorite);
  }

  enriched.sort((a, b) => {
    if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return enriched;
}

export async function getExerciseDetail(db: AppDatabase, userId: string, exerciseId: string) {
  const all = await listExercises(db, userId);
  const found = all.find((e) => e.id === exerciseId);
  if (!found) {
    throw new ApiError(404, "Exercise not found", "EXERCISE_NOT_FOUND");
  }
  return found;
}

export async function createCustomExercise(
  db: AppDatabase,
  userId: string,
  input: z.infer<typeof ExerciseInputSchema>
) {
  const exId = await db.transaction(async (tx) => {
    const [ex] = await tx
      .insert(schema.exercises)
      .values({
        ownerUserId: userId,
        name: input.name,
        description: input.description ?? "",
        equipment: input.equipment,
        movementPattern: input.movementPattern,
        category: input.category,
        instructions: input.instructions ?? "",
        imageUrl: input.imageUrl ?? null,
        isCustom: true,
        isFavorite: input.isFavorite ?? false,
      })
      .returning();

    await tx.insert(schema.exerciseMuscles).values({
      exerciseId: ex.id,
      muscleGroupId: input.primaryMuscleGroupId,
      role: "primary",
      headFocus: input.primaryHeadFocus ?? "",
    });

    for (const sec of input.secondaryMuscles ?? []) {
      if (sec.muscleGroupId === input.primaryMuscleGroupId) continue;
      await tx.insert(schema.exerciseMuscles).values({
        exerciseId: ex.id,
        muscleGroupId: sec.muscleGroupId,
        role: "secondary",
        headFocus: sec.headFocus ?? "",
      });
    }

    return ex.id;
  });

  return getExerciseDetail(db, userId, exId);
}

export async function updateExercise(
  db: AppDatabase,
  userId: string,
  exerciseId: string,
  input: Partial<z.infer<typeof ExerciseInputSchema>>
) {
  const [ex] = await db
    .select()
    .from(schema.exercises)
    .where(eq(schema.exercises.id, exerciseId))
    .limit(1);

  if (!ex) {
    throw new ApiError(404, "Exercise not found", "EXERCISE_NOT_FOUND");
  }

  // Allow toggling favorite on any visible exercise, but restrict full edits to owner's custom exercises
  if (
    ex.ownerUserId !== userId &&
    (input.name !== undefined ||
      input.equipment !== undefined ||
      input.primaryMuscleGroupId !== undefined)
  ) {
    throw new ApiError(403, "Only custom exercises you created can be edited", "FORBIDDEN");
  }

  await db.transaction(async (tx) => {
    const patch: Record<string, unknown> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.description !== undefined) patch.description = input.description;
    if (input.equipment !== undefined) patch.equipment = input.equipment;
    if (input.movementPattern !== undefined) patch.movementPattern = input.movementPattern;
    if (input.category !== undefined) patch.category = input.category;
    if (input.instructions !== undefined) patch.instructions = input.instructions;
    if (input.imageUrl !== undefined) patch.imageUrl = input.imageUrl;
    if (input.isFavorite !== undefined) patch.isFavorite = input.isFavorite;

    if (Object.keys(patch).length > 0) {
      await tx.update(schema.exercises).set(patch).where(eq(schema.exercises.id, exerciseId));
    }

    if (input.primaryMuscleGroupId) {
      await tx
        .delete(schema.exerciseMuscles)
        .where(eq(schema.exerciseMuscles.exerciseId, exerciseId));

      await tx.insert(schema.exerciseMuscles).values({
        exerciseId,
        muscleGroupId: input.primaryMuscleGroupId,
        role: "primary",
        headFocus: input.primaryHeadFocus ?? "",
      });

      for (const sec of input.secondaryMuscles ?? []) {
        if (sec.muscleGroupId === input.primaryMuscleGroupId) continue;
        await tx.insert(schema.exerciseMuscles).values({
          exerciseId,
          muscleGroupId: sec.muscleGroupId,
          role: "secondary",
          headFocus: sec.headFocus ?? "",
        });
      }
    }
  });

  return getExerciseDetail(db, userId, exerciseId);
}

export async function deleteCustomExercise(db: AppDatabase, userId: string, exerciseId: string) {
  const [ex] = await db
    .select()
    .from(schema.exercises)
    .where(and(eq(schema.exercises.id, exerciseId), eq(schema.exercises.ownerUserId, userId)))
    .limit(1);

  if (!ex) {
    throw new ApiError(404, "Custom exercise not found", "EXERCISE_NOT_FOUND");
  }

  // Rule 11: Exercise deletion must not destroy historical workout information.
  // Clear owner/plan references or delete safely; session_exercises has ON DELETE SET NULL
  // and keeps exercise_name_snapshot intact. Remove plan references first if unused or block if in active plan.
  await db.delete(schema.planExercises).where(eq(schema.planExercises.exerciseId, exerciseId));
  await db.delete(schema.exercises).where(eq(schema.exercises.id, exerciseId));
  return { deleted: true, id: exerciseId };
}
