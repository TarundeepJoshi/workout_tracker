export type WeightUnit = "kg" | "lb";
export type BodyweightLoadMode = "added_load" | "bodyweight_only" | "estimated_effective";

const KG_TO_LB = 2.2046226218;

export function toDisplayWeight(weightKg: number, unit: WeightUnit = "kg"): number {
  if (!Number.isFinite(weightKg)) return 0;
  return unit === "lb" ? Math.round(weightKg * KG_TO_LB * 10) / 10 : Math.round(weightKg * 100) / 100;
}

export function toKg(value: number, unit: WeightUnit = "kg"): number {
  if (!Number.isFinite(value)) return 0;
  return unit === "lb" ? Math.round((value / KG_TO_LB) * 100) / 100 : Math.round(value * 100) / 100;
}

export function formatWeight(weightKg: number | null | undefined, unit: WeightUnit = "kg"): string {
  if (weightKg === null || weightKg === undefined) return "—";
  const val = toDisplayWeight(weightKg, unit);
  return `${val} ${unit}`;
}

/**
 * Computes effective load in kg for a set.
 * Bodyweight exercises respect the user's configured bodyweightLoadMode rather than
 * silently using 0 kg or full bodyweight.
 */
export function resolveEffectiveLoadKg(params: {
  weightKg: number | null | undefined;
  equipment?: string | null;
  userWeightKg?: number | null;
  bodyweightLoadMode?: BodyweightLoadMode;
}): number {
  const externalWeight = params.weightKg ?? 0;
  const isBodyweight = (params.equipment ?? "").toLowerCase() === "bodyweight";

  if (!isBodyweight) {
    return Math.max(0, externalWeight);
  }

  const mode = params.bodyweightLoadMode ?? "added_load";
  const bw = params.userWeightKg && params.userWeightKg > 0 ? params.userWeightKg : 0;

  if (mode === "bodyweight_only") {
    return bw > 0 ? bw + externalWeight : externalWeight;
  }
  if (mode === "estimated_effective") {
    // Standard ~68% effective bodyweight factor for calisthenics like pull-ups/dips + external load
    return bw > 0 ? Math.round((bw * 0.68 + externalWeight) * 100) / 100 : externalWeight;
  }
  // 'added_load': counts external added weight only (0 if none)
  return Math.max(0, externalWeight);
}

/**
 * Calculates volume for a single completed working set: weight * reps.
 * Warmup or incomplete sets always return 0 for working training volume.
 */
export function calculateSetVolume(params: {
  weightKg: number | null | undefined;
  reps: number | null | undefined;
  completed: boolean;
  isWarmup: boolean;
  equipment?: string | null;
  userWeightKg?: number | null;
  bodyweightLoadMode?: BodyweightLoadMode;
}): number {
  if (!params.completed || params.isWarmup) return 0;
  const reps = params.reps ?? 0;
  if (reps <= 0) return 0;

  const effectiveLoad = resolveEffectiveLoadKg({
    weightKg: params.weightKg,
    equipment: params.equipment,
    userWeightKg: params.userWeightKg,
    bodyweightLoadMode: params.bodyweightLoadMode,
  });

  return Math.round(effectiveLoad * reps * 100) / 100;
}

/**
 * Epley estimated 1RM formula: Weight * (1 + Reps / 30).
 * Validated for reps in [1, 15]. Returns null outside that range because
 * linear 1RM formulas lose validity at very high rep ranges.
 */
export function calculateEstimated1RM(
  weightKg: number | null | undefined,
  reps: number | null | undefined
): number | null {
  if (weightKg === null || weightKg === undefined || reps === null || reps === undefined) {
    return null;
  }
  if (weightKg <= 0 || reps < 1 || reps > 15) {
    return null;
  }
  if (reps === 1) {
    return Math.round(weightKg * 100) / 100;
  }
  return Math.round(weightKg * (1 + reps / 30) * 100) / 100;
}

export interface SetPerformanceInput {
  id: string;
  exerciseId: string;
  sessionId: string;
  achievedAt: Date;
  weightKg: number | null;
  reps: number | null;
  completed: boolean;
  isWarmup: boolean;
}

export interface ComputedPR {
  exerciseId: string;
  recordType:
    | "heaviest_weight"
    | "best_e1rm"
    | "best_reps_at_weight"
    | "best_set_volume"
    | "best_session_volume";
  value: number;
  contextValue: string;
  achievedAt: Date;
  sourceSetId: string | null;
  sessionId: string;
}

/**
 * Deterministically derives all exercise-specific personal records from completed working sets.
 */
export function computePersonalRecords(sets: SetPerformanceInput[]): ComputedPR[] {
  const validSets = sets.filter(
    (s) => s.completed && !s.isWarmup && (s.reps ?? 0) > 0 && (s.weightKg ?? 0) >= 0
  );

  const byExercise = new Map<string, SetPerformanceInput[]>();
  for (const s of validSets) {
    const list = byExercise.get(s.exerciseId) ?? [];
    list.push(s);
    byExercise.set(s.exerciseId, list);
  }

  const results: ComputedPR[] = [];

  for (const [exerciseId, exSets] of byExercise.entries()) {
    let heaviest: SetPerformanceInput | null = null;
    let bestE1rm: { set: SetPerformanceInput; value: number } | null = null;
    let bestReps: SetPerformanceInput | null = null;
    let bestSetVol: { set: SetPerformanceInput; value: number } | null = null;

    const sessionTotals = new Map<
      string,
      { total: number; achievedAt: Date; setId: string }
    >();

    for (const s of exSets) {
      const w = s.weightKg ?? 0;
      const r = s.reps ?? 0;

      if (w > 0 && (!heaviest || w > (heaviest.weightKg ?? 0))) {
        heaviest = s;
      }

      const e1rm = calculateEstimated1RM(w, r);
      if (e1rm !== null && (!bestE1rm || e1rm > bestE1rm.value)) {
        bestE1rm = { set: s, value: e1rm };
      }

      if (
        !bestReps ||
        r > (bestReps.reps ?? 0) ||
        (r === (bestReps.reps ?? 0) && w > (bestReps.weightKg ?? 0))
      ) {
        bestReps = s;
      }

      const setVol = Math.round(w * r * 100) / 100;
      if (setVol > 0 && (!bestSetVol || setVol > bestSetVol.value)) {
        bestSetVol = { set: s, value: setVol };
      }

      if (setVol > 0) {
        const existing = sessionTotals.get(s.sessionId);
        sessionTotals.set(s.sessionId, {
          total: Math.round(((existing?.total ?? 0) + setVol) * 100) / 100,
          achievedAt: s.achievedAt,
          setId: existing?.setId ?? s.id,
        });
      }
    }

    if (heaviest) {
      results.push({
        exerciseId,
        recordType: "heaviest_weight",
        value: heaviest.weightKg ?? 0,
        contextValue: `${heaviest.weightKg ?? 0} kg × ${heaviest.reps ?? 0} reps`,
        achievedAt: heaviest.achievedAt,
        sourceSetId: heaviest.id,
        sessionId: heaviest.sessionId,
      });
    }

    if (bestE1rm) {
      results.push({
        exerciseId,
        recordType: "best_e1rm",
        value: bestE1rm.value,
        contextValue: `Est. from ${bestE1rm.set.weightKg ?? 0} kg × ${bestE1rm.set.reps ?? 0}`,
        achievedAt: bestE1rm.set.achievedAt,
        sourceSetId: bestE1rm.set.id,
        sessionId: bestE1rm.set.sessionId,
      });
    }

    if (bestReps) {
      results.push({
        exerciseId,
        recordType: "best_reps_at_weight",
        value: bestReps.reps ?? 0,
        contextValue: `${bestReps.reps ?? 0} reps @ ${bestReps.weightKg ?? 0} kg`,
        achievedAt: bestReps.achievedAt,
        sourceSetId: bestReps.id,
        sessionId: bestReps.sessionId,
      });
    }

    if (bestSetVol) {
      results.push({
        exerciseId,
        recordType: "best_set_volume",
        value: bestSetVol.value,
        contextValue: `${bestSetVol.set.weightKg ?? 0} kg × ${bestSetVol.set.reps ?? 0}`,
        achievedAt: bestSetVol.set.achievedAt,
        sourceSetId: bestSetVol.set.id,
        sessionId: bestSetVol.set.sessionId,
      });
    }

    let bestSession: { sessionId: string; total: number; achievedAt: Date; setId: string } | null =
      null;
    for (const [sessionId, info] of sessionTotals.entries()) {
      if (!bestSession || info.total > bestSession.total) {
        bestSession = { sessionId, ...info };
      }
    }
    if (bestSession) {
      results.push({
        exerciseId,
        recordType: "best_session_volume",
        value: bestSession.total,
        contextValue: `${bestSession.total} kg total session volume`,
        achievedAt: bestSession.achievedAt,
        sourceSetId: bestSession.setId,
        sessionId: bestSession.sessionId,
      });
    }
  }

  return results;
}

/**
 * Formats a Date into YYYY-MM-DD in the user's configured IANA timezone.
 */
export function formatDateInTimezone(date: Date, timezone: string = "UTC"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Computes consecutive-week or consecutive-day training streak based on completed workout dates.
 * Uses weekly consistency streak (weeks with >= 1 completed workout up to current week)
 * as well as active day streak.
 */
export function calculateWorkoutStreakWeeks(completedDates: Date[], timezone: string = "UTC"): number {
  if (completedDates.length === 0) return 0;

  const weekKey = (d: Date): string => {
    const iso = formatDateInTimezone(d, timezone);
    const dt = new Date(`${iso}T00:00:00Z`);
    const day = dt.getUTCDay();
    const diffToMon = (day + 6) % 7;
    dt.setUTCDate(dt.getUTCDate() - diffToMon);
    return dt.toISOString().slice(0, 10);
  };

  const activeWeeks = new Set(completedDates.map(weekKey));
  const now = new Date();
  const currentWeek = weekKey(now);

  let cursor = new Date(`${currentWeek}T00:00:00Z`);
  // If user hasn't trained yet this week, check starting from last week
  if (!activeWeeks.has(currentWeek)) {
    cursor.setUTCDate(cursor.getUTCDate() - 7);
    if (!activeWeeks.has(cursor.toISOString().slice(0, 10))) {
      return 0;
    }
  }

  let streak = 0;
  while (activeWeeks.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 7);
  }
  return streak;
}
