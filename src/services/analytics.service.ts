import { and, desc, eq, inArray } from "drizzle-orm";
import { schema, type AppDatabase } from "@/db";
import {
  calculateEstimated1RM,
  calculateSetVolume,
  calculateWorkoutStreakWeeks,
  formatDateInTimezone,
  type BodyweightLoadMode,
} from "@/lib/fitness-math";
import { listUserPlans } from "./plans.service";

export type AnalyticsTimeframe = "daily" | "weekly" | "monthly" | "yearly" | "custom";

export interface AnalyticsFilters {
  timeframe?: AnalyticsTimeframe;
  startDate?: string;
  endDate?: string;
  planId?: string;
  muscleSlug?: string;
  exerciseId?: string;
}

interface EnrichedCompletedSet {
  sessionId: string;
  sessionName: string;
  planId: string | null;
  startedAt: Date;
  completedAt: Date;
  exerciseId: string | null;
  exerciseName: string;
  equipment: string;
  weightKg: number | null;
  reps: number | null;
  volumeKg: number;
  estimated1RM: number | null;
  primaryMuscleSlug: string | null;
  primaryMuscleName: string | null;
  primaryHeadFocus: string | null;
  secondaryMuscles: Array<{ slug: string; name: string; headFocus: string }>;
}

async function loadCompletedTrainingData(db: AppDatabase, userId: string) {
  const [profile] = await db
    .select()
    .from(schema.userProfiles)
    .where(eq(schema.userProfiles.userId, userId))
    .limit(1);

  const timezone = profile?.timezone || "UTC";
  const userWeightKg = profile?.weightKg ? Number(profile.weightKg) : null;
  const bwMode = (profile?.bodyweightLoadMode as BodyweightLoadMode) ?? "added_load";

  const sessions = await db
    .select()
    .from(schema.workoutSessions)
    .where(
      and(
        eq(schema.workoutSessions.userId, userId),
        eq(schema.workoutSessions.status, "completed")
      )
    )
    .orderBy(desc(schema.workoutSessions.startedAt));

  if (sessions.length === 0) {
    return { timezone, userWeightKg, bwMode, sessions: [], sets: [] as EnrichedCompletedSet[] };
  }

  const sessionIds = sessions.map((s) => s.id);
  const seRows = await db
    .select()
    .from(schema.sessionExercises)
    .where(inArray(schema.sessionExercises.sessionId, sessionIds));

  const seIds = seRows.map((se) => se.id);
  const setRows =
    seIds.length > 0
      ? await db
          .select()
          .from(schema.workoutSets)
          .where(
            and(
              inArray(schema.workoutSets.sessionExerciseId, seIds),
              eq(schema.workoutSets.completed, true),
              eq(schema.workoutSets.isWarmup, false)
            )
          )
      : [];

  const exIds = Array.from(
    new Set(seRows.map((s) => s.exerciseId).filter((id): id is string => id !== null))
  );

  const exMeta =
    exIds.length > 0
      ? await db.select().from(schema.exercises).where(inArray(schema.exercises.id, exIds))
      : [];
  const exById = new Map(exMeta.map((e) => [e.id, e]));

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

  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const seById = new Map(seRows.map((se) => [se.id, se]));

  const enrichedSets: EnrichedCompletedSet[] = [];

  for (const ws of setRows) {
    const se = seById.get(ws.sessionExerciseId);
    if (!se) continue;
    const sess = sessionById.get(se.sessionId);
    if (!sess) continue;

    const ex = se.exerciseId ? exById.get(se.exerciseId) : undefined;
    const equipment = ex?.equipment ?? "barbell";
    const weightKg = ws.weightKg !== null ? Number(ws.weightKg) : null;
    const volumeKg = calculateSetVolume({
      weightKg,
      reps: ws.reps,
      completed: ws.completed,
      isWarmup: ws.isWarmup,
      equipment,
      userWeightKg,
      bodyweightLoadMode: bwMode,
    });

    const muscles = se.exerciseId
      ? exMuscleRows.filter((m) => m.exerciseId === se.exerciseId)
      : [];
    const primary = muscles.find((m) => m.role === "primary");
    const secondary = muscles
      .filter((m) => m.role === "secondary")
      .map((m) => ({ slug: m.muscleSlug, name: m.muscleName, headFocus: m.headFocus }));

    enrichedSets.push({
      sessionId: sess.id,
      sessionName: sess.sessionName,
      planId: sess.planId,
      startedAt: sess.startedAt,
      completedAt: sess.completedAt ?? sess.startedAt,
      exerciseId: se.exerciseId,
      exerciseName: se.exerciseNameSnapshot,
      equipment,
      weightKg,
      reps: ws.reps,
      volumeKg,
      estimated1RM: calculateEstimated1RM(weightKg, ws.reps),
      primaryMuscleSlug: primary?.muscleSlug ?? null,
      primaryMuscleName: primary?.muscleName ?? null,
      primaryHeadFocus: primary?.headFocus ?? null,
      secondaryMuscles: secondary,
    });
  }

  return { timezone, userWeightKg, bwMode, sessions, sets: enrichedSets };
}

function getBucketKey(date: Date, timeframe: AnalyticsTimeframe, timezone: string): string {
  const iso = formatDateInTimezone(date, timezone); // YYYY-MM-DD
  if (timeframe === "daily" || timeframe === "custom") {
    return iso;
  }
  if (timeframe === "weekly") {
    const dt = new Date(`${iso}T00:00:00Z`);
    const day = dt.getUTCDay();
    const diffToMon = (day + 6) % 7;
    dt.setUTCDate(dt.getUTCDate() - diffToMon);
    return dt.toISOString().slice(0, 10);
  }
  if (timeframe === "monthly") {
    return iso.slice(0, 7); // YYYY-MM
  }
  return iso.slice(0, 4); // YYYY
}

function getDateRangeBounds(filters: AnalyticsFilters): { start: Date | null; end: Date | null } {
  const now = new Date();
  if (filters.startDate || filters.endDate) {
    return {
      start: filters.startDate ? new Date(`${filters.startDate}T00:00:00Z`) : null,
      end: filters.endDate ? new Date(`${filters.endDate}T23:59:59.999Z`) : null,
    };
  }
  const tf = filters.timeframe ?? "weekly";
  if (tf === "daily") {
    return { start: new Date(now.getTime() - 14 * 86400000), end: now };
  }
  if (tf === "weekly") {
    return { start: new Date(now.getTime() - 84 * 86400000), end: now };
  }
  if (tf === "monthly") {
    return { start: new Date(now.getTime() - 365 * 86400000), end: now };
  }
  return { start: null, end: null };
}

export async function getAnalyticsData(
  db: AppDatabase,
  userId: string,
  filters: AnalyticsFilters = {}
) {
  const timeframe: AnalyticsTimeframe = filters.timeframe ?? "weekly";
  const { timezone, sessions, sets } = await loadCompletedTrainingData(db, userId);
  const { start, end } = getDateRangeBounds(filters);

  const filteredSets = sets.filter((s) => {
    const d = s.completedAt;
    if (start && d < start) return false;
    if (end && d > end) return false;
    if (filters.planId && s.planId !== filters.planId) return false;
    if (filters.exerciseId && s.exerciseId !== filters.exerciseId) return false;
    if (filters.muscleSlug) {
      const matchesPrimary = s.primaryMuscleSlug === filters.muscleSlug;
      const matchesSecondary = s.secondaryMuscles.some((m) => m.slug === filters.muscleSlug);
      if (!matchesPrimary && !matchesSecondary) return false;
    }
    return true;
  });

  const matchingSessionIds = new Set(filteredSets.map((s) => s.sessionId));
  const filteredSessions = sessions.filter((sess) => {
    const d = sess.completedAt ?? sess.startedAt;
    if (start && d < start) return false;
    if (end && d > end) return false;
    if (filters.planId && sess.planId !== filters.planId) return false;
    if ((filters.exerciseId || filters.muscleSlug) && !matchingSessionIds.has(sess.id)) {
      return false;
    }
    return true;
  });

  // Group into time buckets
  const buckets = new Map<
    string,
    {
      period: string;
      volumeKg: number;
      setsCount: number;
      repsCount: number;
      sessionIds: Set<string>;
    }
  >();

  for (const s of filteredSessions) {
    const key = getBucketKey(s.completedAt ?? s.startedAt, timeframe, timezone);
    const b = buckets.get(key) ?? {
      period: key,
      volumeKg: 0,
      setsCount: 0,
      repsCount: 0,
      sessionIds: new Set<string>(),
    };
    b.sessionIds.add(s.id);
    buckets.set(key, b);
  }

  for (const ws of filteredSets) {
    const key = getBucketKey(ws.completedAt, timeframe, timezone);
    const b = buckets.get(key) ?? {
      period: key,
      volumeKg: 0,
      setsCount: 0,
      repsCount: 0,
      sessionIds: new Set<string>(),
    };
    b.volumeKg = Math.round((b.volumeKg + ws.volumeKg) * 100) / 100;
    b.setsCount += 1;
    b.repsCount += ws.reps ?? 0;
    b.sessionIds.add(ws.sessionId);
    buckets.set(key, b);
  }

  const timeSeries = Array.from(buckets.values())
    .map((b) => ({
      period: b.period,
      volumeKg: b.volumeKg,
      workouts: b.sessionIds.size,
      sets: b.setsCount,
      reps: b.repsCount,
      avgSessionVolumeKg:
        b.sessionIds.size > 0 ? Math.round((b.volumeKg / b.sessionIds.size) * 100) / 100 : 0,
    }))
    .sort((a, b) => a.period.localeCompare(b.period));

  // Muscle-group analytics (transparent direct vs indirect rules)
  const muscleMap = new Map<
    string,
    {
      slug: string;
      name: string;
      directSets: number;
      indirectSets: number;
      directVolumeKg: number;
      sessionIds: Set<string>;
      headBreakdown: Map<string, number>;
    }
  >();

  for (const ws of filteredSets) {
    if (ws.primaryMuscleSlug && ws.primaryMuscleName) {
      const m = muscleMap.get(ws.primaryMuscleSlug) ?? {
        slug: ws.primaryMuscleSlug,
        name: ws.primaryMuscleName,
        directSets: 0,
        indirectSets: 0,
        directVolumeKg: 0,
        sessionIds: new Set<string>(),
        headBreakdown: new Map<string, number>(),
      };
      m.directSets += 1;
      m.directVolumeKg = Math.round((m.directVolumeKg + ws.volumeKg) * 100) / 100;
      m.sessionIds.add(ws.sessionId);
      if (ws.primaryHeadFocus) {
        m.headBreakdown.set(
          ws.primaryHeadFocus,
          (m.headBreakdown.get(ws.primaryHeadFocus) ?? 0) + 1
        );
      }
      muscleMap.set(ws.primaryMuscleSlug, m);
    }

    for (const sec of ws.secondaryMuscles) {
      const m = muscleMap.get(sec.slug) ?? {
        slug: sec.slug,
        name: sec.name,
        directSets: 0,
        indirectSets: 0,
        directVolumeKg: 0,
        sessionIds: new Set<string>(),
        headBreakdown: new Map<string, number>(),
      };
      m.indirectSets += 1;
      m.sessionIds.add(ws.sessionId);
      muscleMap.set(sec.slug, m);
    }
  }

  const muscleGroups = Array.from(muscleMap.values())
    .map((m) => ({
      slug: m.slug,
      name: m.name,
      directSets: m.directSets,
      indirectSets: m.indirectSets,
      effectiveWeightedSets: Math.round((m.directSets + m.indirectSets * 0.5) * 10) / 10,
      directVolumeKg: m.directVolumeKg,
      sessionsTrained: m.sessionIds.size,
      heads: Array.from(m.headBreakdown.entries()).map(([head, setsCount]) => ({
        head,
        sets: setsCount,
      })),
    }))
    .sort((a, b) => b.directSets - a.directSets);

  const totalVolumeKg =
    Math.round(filteredSets.reduce((sum, s) => sum + s.volumeKg, 0) * 100) / 100;
  const totalSets = filteredSets.length;
  const totalReps = filteredSets.reduce((sum, s) => sum + (s.reps ?? 0), 0);

  // Exercise frequency & volume breakdown
  const exAgg = new Map<
    string,
    {
      exerciseId: string;
      exerciseName: string;
      sessions: Set<string>;
      sets: number;
      volumeKg: number;
      maxWeightKg: number;
      bestE1rmKg: number | null;
    }
  >();

  for (const ws of filteredSets) {
    if (!ws.exerciseId) continue;
    const item = exAgg.get(ws.exerciseId) ?? {
      exerciseId: ws.exerciseId,
      exerciseName: ws.exerciseName,
      sessions: new Set<string>(),
      sets: 0,
      volumeKg: 0,
      maxWeightKg: 0,
      bestE1rmKg: null,
    };
    item.sessions.add(ws.sessionId);
    item.sets += 1;
    item.volumeKg = Math.round((item.volumeKg + ws.volumeKg) * 100) / 100;
    if ((ws.weightKg ?? 0) > item.maxWeightKg) {
      item.maxWeightKg = ws.weightKg ?? 0;
    }
    if (ws.estimated1RM !== null && (item.bestE1rmKg === null || ws.estimated1RM > item.bestE1rmKg)) {
      item.bestE1rmKg = ws.estimated1RM;
    }
    exAgg.set(ws.exerciseId, item);
  }

  const topExercises = Array.from(exAgg.values())
    .map((e) => ({
      exerciseId: e.exerciseId,
      exerciseName: e.exerciseName,
      sessionsCount: e.sessions.size,
      setsCount: e.sets,
      volumeKg: e.volumeKg,
      maxWeightKg: e.maxWeightKg,
      bestE1rmKg: e.bestE1rmKg,
    }))
    .sort((a, b) => b.volumeKg - a.volumeKg);

  return {
    timeframe,
    timezone,
    summary: {
      totalWorkouts: filteredSessions.length,
      totalVolumeKg,
      totalSets,
      totalReps,
      avgSessionVolumeKg:
        filteredSessions.length > 0
          ? Math.round((totalVolumeKg / filteredSessions.length) * 100) / 100
          : 0,
    },
    timeSeries,
    muscleGroups,
    topExercises,
  };
}

export async function getExerciseProgression(
  db: AppDatabase,
  userId: string,
  exerciseId: string
) {
  const { timezone, sets } = await loadCompletedTrainingData(db, userId);
  const exSets = sets.filter((s) => s.exerciseId === exerciseId);

  const bySession = new Map<
    string,
    {
      sessionId: string;
      date: string;
      completedAt: Date;
      maxWeightKg: number;
      bestE1rmKg: number | null;
      totalVolumeKg: number;
      totalReps: number;
      setsCount: number;
      bestSetLabel: string;
      bestSetScore: number;
    }
  >();

  for (const s of exSets) {
    const existing = bySession.get(s.sessionId) ?? {
      sessionId: s.sessionId,
      date: formatDateInTimezone(s.completedAt, timezone),
      completedAt: s.completedAt,
      maxWeightKg: 0,
      bestE1rmKg: null,
      totalVolumeKg: 0,
      totalReps: 0,
      setsCount: 0,
      bestSetLabel: "—",
      bestSetScore: -1,
    };

    const w = s.weightKg ?? 0;
    const r = s.reps ?? 0;
    if (w > existing.maxWeightKg) existing.maxWeightKg = w;
    if (
      s.estimated1RM !== null &&
      (existing.bestE1rmKg === null || s.estimated1RM > existing.bestE1rmKg)
    ) {
      existing.bestE1rmKg = s.estimated1RM;
    }
    existing.totalVolumeKg = Math.round((existing.totalVolumeKg + s.volumeKg) * 100) / 100;
    existing.totalReps += r;
    existing.setsCount += 1;

    const score = s.estimated1RM ?? w * r;
    if (score > existing.bestSetScore) {
      existing.bestSetScore = score;
      existing.bestSetLabel = `${w} kg × ${r}`;
    }

    bySession.set(s.sessionId, existing);
  }

  return Array.from(bySession.values()).sort(
    (a, b) => a.completedAt.getTime() - b.completedAt.getTime()
  );
}

export async function getDashboardOverview(db: AppDatabase, userId: string) {
  const [userRow] = await db
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email })
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .limit(1);

  const plans = await listUserPlans(db, userId);
  const activePlan = plans.find((p) => p.status === "active") ?? plans[0] ?? null;

  const { timezone, sessions, sets } = await loadCompletedTrainingData(db, userId);

  const now = new Date();
  const todayIso = formatDateInTimezone(now, timezone);
  const todayDt = new Date(`${todayIso}T00:00:00Z`);
  const diffToMon = (todayDt.getUTCDay() + 6) % 7;
  const weekStart = new Date(todayDt.getTime() - diffToMon * 86400000);

  const weeklyWorkouts = sessions.filter(
    (s) => (s.completedAt ?? s.startedAt) >= weekStart
  ).length;

  const totalVolumeKg = Math.round(sets.reduce((sum, s) => sum + s.volumeKg, 0) * 100) / 100;
  const streakWeeks = calculateWorkoutStreakWeeks(
    sessions.map((s) => s.completedAt ?? s.startedAt),
    timezone
  );

  // Average weekly frequency across active span
  let avgWeeklyFrequency = 0;
  if (sessions.length > 0) {
    const oldest = sessions[sessions.length - 1].completedAt ?? sessions[sessions.length - 1].startedAt;
    const weeksSpan = Math.max(1, (now.getTime() - oldest.getTime()) / (7 * 86400000));
    avgWeeklyFrequency = Math.round((sessions.length / weeksSpan) * 10) / 10;
  }

  const prRows = await db
    .select({
      id: schema.personalRecords.id,
      exerciseId: schema.personalRecords.exerciseId,
      exerciseName: schema.exercises.name,
      recordType: schema.personalRecords.recordType,
      value: schema.personalRecords.value,
      contextValue: schema.personalRecords.contextValue,
      achievedAt: schema.personalRecords.achievedAt,
    })
    .from(schema.personalRecords)
    .innerJoin(schema.exercises, eq(schema.personalRecords.exerciseId, schema.exercises.id))
    .where(eq(schema.personalRecords.userId, userId))
    .orderBy(desc(schema.personalRecords.achievedAt));

  // Determine current week number in active plan & upcoming training day dynamically
  let currentWeekNumber = 1;
  if (activePlan?.startDate) {
    const startMs = new Date(`${activePlan.startDate}T00:00:00Z`).getTime();
    currentWeekNumber = Math.max(1, Math.floor((now.getTime() - startMs) / (7 * 86400000)) + 1);
  }

  let upcomingDay = null;
  if (activePlan) {
    const trainingDays = activePlan.days.filter((d) => d.dayType === "training");
    if (trainingDays.length > 0) {
      const lastCompleted = sessions[0];
      if (lastCompleted?.planDayId) {
        const idx = trainingDays.findIndex((d) => d.id === lastCompleted.planDayId);
        upcomingDay =
          idx >= 0 ? trainingDays[(idx + 1) % trainingDays.length] : trainingDays[0];
      } else {
        upcomingDay = trainingDays[0];
      }
    }
  }

  const weeklyAnalytics = await getAnalyticsData(db, userId, { timeframe: "weekly" });

  // Active in-progress session check
  const [inProgress] = await db
    .select({
      id: schema.workoutSessions.id,
      sessionName: schema.workoutSessions.sessionName,
      startedAt: schema.workoutSessions.startedAt,
    })
    .from(schema.workoutSessions)
    .where(
      and(
        eq(schema.workoutSessions.userId, userId),
        eq(schema.workoutSessions.status, "in_progress")
      )
    )
    .orderBy(desc(schema.workoutSessions.startedAt))
    .limit(1);

  const lastCompletedSession = sessions[0]
    ? {
        id: sessions[0].id,
        sessionName: sessions[0].sessionName,
        completedAt: sessions[0].completedAt ?? sessions[0].startedAt,
      }
    : null;

  return {
    user: userRow,
    activePlan,
    currentWeekNumber,
    inProgressSession: inProgress ?? null,
    lastCompletedSession,
    upcomingDay,
    kpis: {
      totalWorkouts: sessions.length,
      weeklyWorkouts,
      totalVolumeKg,
      streakWeeks,
      personalRecordsCount: prRows.length,
      avgWeeklyFrequency,
    },
    recentPersonalRecords: prRows.slice(0, 6).map((p) => ({
      ...p,
      value: Number(p.value),
    })),
    charts: {
      timeSeries: weeklyAnalytics.timeSeries,
      muscleGroups: weeklyAnalytics.muscleGroups,
      topExercises: weeklyAnalytics.topExercises,
    },
  };
}
