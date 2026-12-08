"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, Award, Clock, Play } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { useApp } from "@/components/providers/AppContext";
import { Badge, Button, Card, LoadingSpinner, Select } from "@/components/ui/Primitives";
import {
  CHART_COLORS,
  MUSCLE_PALETTE,
  TOOLTIP_LABEL_STYLE,
  TOOLTIP_STYLE,
} from "@/components/charts/chartTheme";
import { format } from "date-fns";

interface DashboardResponse {
  user: { id: string; name: string; email: string };
  activePlan: {
    id: string;
    name: string;
    goal: string;
    status: string;
    totalTrainingDays: number;
    totalRestDays: number;
    currentVersionNumber: number;
  } | null;
  currentWeekNumber: number;
  inProgressSession: { id: string; sessionName: string; startedAt: string } | null;
  lastCompletedSession: { id: string; sessionName: string; completedAt: string } | null;
  upcomingDay: {
    id: string;
    dayName: string;
    description: string;
    estimatedMinutes: number | null;
    exercises: Array<{
      id: string;
      exerciseId: string;
      exerciseName: string;
      plannedSets: number;
      minReps: number;
      maxReps: number;
    }>;
  } | null;
  kpis: {
    totalWorkouts: number;
    weeklyWorkouts: number;
    totalVolumeKg: number;
    streakWeeks: number;
    personalRecordsCount: number;
    avgWeeklyFrequency: number;
  };
  recentPersonalRecords: Array<{
    id: string;
    exerciseId: string;
    exerciseName: string;
    recordType: string;
    value: number;
    contextValue: string;
    achievedAt: string;
  }>;
  charts: {
    timeSeries: Array<{
      period: string;
      volumeKg: number;
      workouts: number;
      sets: number;
    }>;
    muscleGroups: Array<{
      slug: string;
      name: string;
      directSets: number;
      indirectSets: number;
      directVolumeKg: number;
    }>;
    topExercises: Array<{
      exerciseId: string;
      exerciseName: string;
      maxWeightKg: number;
      volumeKg: number;
    }>;
  };
}

interface ProgressionPoint {
  date: string;
  maxWeightKg: number;
  bestE1rmKg: number | null;
  totalVolumeKg: number;
  bestSetLabel: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const { convertWeightValue, unit, displayWeight } = useApp();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedExId, setSelectedExId] = useState<string>("");
  const [progression, setProgression] = useState<ProgressionPoint[]>([]);
  const [startingWorkout, setStartingWorkout] = useState(false);

  useEffect(() => {
    apiFetch<DashboardResponse>("/api/v1/analytics/dashboard")
      .then((res) => {
        setData(res);
        if (res.charts.topExercises.length > 0) {
          setSelectedExId(res.charts.topExercises[0].exerciseId);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedExId) return;
    apiFetch<ProgressionPoint[]>(`/api/v1/analytics/exercise-progression/${selectedExId}`)
      .then(setProgression)
      .catch(() => setProgression([]));
  }, [selectedExId]);

  async function handleStartNextWorkout() {
    if (!data?.activePlan || !data?.upcomingDay) {
      router.push("/workout");
      return;
    }
    setStartingWorkout(true);
    try {
      const session = await apiFetch<{ id: string }>("/api/v1/workout-sessions/start", {
        method: "POST",
        body: JSON.stringify({
          planId: data.activePlan.id,
          planDayId: data.upcomingDay.id,
        }),
      });
      router.push(`/workout/${session.id}`);
    } finally {
      setStartingWorkout(false);
    }
  }

  if (loading || !data) {
    return <LoadingSpinner label="Loading overview" />;
  }

  const volumeSeries = data.charts.timeSeries.map((pt) => ({
    ...pt,
    displayVolume: Math.round(convertWeightValue(pt.volumeKg) ?? 0),
  }));

  const progressionSeries = progression.map((p) => ({
    ...p,
    displayWeight: convertWeightValue(p.maxWeightKg) ?? 0,
    displayE1rm: p.bestE1rmKg !== null ? convertWeightValue(p.bestE1rmKg) : null,
  }));

  const metrics = [
    {
      label: "Workouts",
      value: String(data.kpis.totalWorkouts),
      note: "All-time completed",
    },
    {
      label: "This Week",
      value: `${data.kpis.weeklyWorkouts} / ${data.activePlan?.totalTrainingDays ?? "—"}`,
      note: "Target pace",
    },
    {
      label: "Total Volume",
      value: `${Math.round(convertWeightValue(data.kpis.totalVolumeKg) ?? 0).toLocaleString()} ${unit}`,
      note: "Working sets",
    },
    {
      label: "Streak",
      value: `${data.kpis.streakWeeks} wk${data.kpis.streakWeeks === 1 ? "" : "s"}`,
      note: "Consecutive weeks",
    },
    {
      label: "Records",
      value: String(data.kpis.personalRecordsCount),
      note: "Verified PRs",
    },
    {
      label: "Frequency",
      value: `${data.kpis.avgWeeklyFrequency}/wk`,
      note: "Rolling average",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Editorial Top Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2 animate-enter">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
            {data.activePlan ? (
              <>
                <span className="inline-block h-2 w-2 rounded-full bg-[var(--positive)]" />
                <span className="font-medium text-[var(--text-primary)]">
                  {data.activePlan.name}
                </span>
                <span className="text-[var(--text-muted)]">·</span>
                <span className="font-mono text-[11px]">
                  v{data.activePlan.currentVersionNumber} · Week {data.currentWeekNumber}
                </span>
              </>
            ) : (
              <span>No active workout plan</span>
            )}
          </div>

          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
            {data.user.name.split(" ")[0]}&rsquo;s Training Log
          </h1>

          <p className="text-xs text-[var(--text-muted)]">
            {data.lastCompletedSession ? (
              <>
                Last session: <span className="text-[var(--text-secondary)] font-medium">{data.lastCompletedSession.sessionName}</span> on{" "}
                {format(new Date(data.lastCompletedSession.completedAt), "MMM d, yyyy")}
              </>
            ) : (
              "Ready to log your first workout session."
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/plans">
            <Button variant="secondary" size="md">
              Manage Plans
            </Button>
          </Link>
          {data.inProgressSession ? (
            <Link href={`/workout/${data.inProgressSession.id}`}>
              <Button variant="success" size="md">
                <Play className="h-3.5 w-3.5 fill-current" />
                Resume {data.inProgressSession.sessionName}
              </Button>
            </Link>
          ) : (
            <Button size="md" onClick={handleStartNextWorkout} disabled={startingWorkout}>
              <Play className="h-3.5 w-3.5 fill-current" />
              {data.upcomingDay
                ? `Start ${data.upcomingDay.dayName.split("—").pop()?.trim()}`
                : "Start Workout"}
            </Button>
          )}
        </div>
      </div>

      {/* Unified Hairline Metric Strip */}
      <Card className="overflow-hidden animate-enter stagger-1">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {metrics.map((m, idx) => (
            <div
              key={m.label}
              className={`p-3.5 sm:p-4 md:px-5 border-[var(--border-subtle)] ${
                idx % 2 === 0 ? "border-r sm:border-r" : "sm:border-r"
              } ${idx < 4 ? "border-b lg:border-b-0" : idx < 3 ? "sm:border-b" : ""} ${
                idx === metrics.length - 1 ? "lg:border-r-0" : ""
              }`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)] truncate">
                {m.label}
              </p>
              <p className="text-lg sm:text-xl md:text-2xl font-bold tabular-nums tracking-tight mt-1 truncate">
                {m.value}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">{m.note}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Primary Asymmetric Grid: Next Session (5) + Weekly Volume (7) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 animate-enter stagger-2">
        <Card className="lg:col-span-5 min-w-0 flex flex-col justify-between overflow-hidden">
          <div>
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-fg)]">
                  Up Next
                </p>
                <h2 className="text-base font-bold mt-0.5">
                  {data.upcomingDay ? data.upcomingDay.dayName : "No Session Queued"}
                </h2>
              </div>
              {data.upcomingDay?.estimatedMinutes ? (
                <span className="inline-flex items-center gap-1 text-xs font-mono text-[var(--text-muted)]">
                  <Clock className="h-3.5 w-3.5" />
                  {data.upcomingDay.estimatedMinutes}m
                </span>
              ) : null}
            </div>

            {data.upcomingDay ? (
              <div className="divide-y divide-[var(--border-subtle)]">
                {data.upcomingDay.exercises.map((ex, idx) => (
                  <div
                    key={ex.id}
                    className="px-5 py-2.5 flex items-center justify-between text-sm hover:bg-[var(--bg-surface-2)]/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-[11px] font-mono text-[var(--text-muted)] w-4">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="font-medium truncate">{ex.exerciseName}</span>
                    </div>
                    <span className="text-xs font-mono text-[var(--text-secondary)] shrink-0 ml-3">
                      {ex.plannedSets} ×{" "}
                      {ex.minReps === ex.maxReps ? ex.minReps : `${ex.minReps}–${ex.maxReps}`}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="p-5 text-sm text-[var(--text-secondary)]">
                Activate a plan to queue your next scheduled workout.
              </p>
            )}
          </div>

          <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/50 flex items-center justify-between">
            <Link
              href="/workout"
              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1"
            >
              Choose another day <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {data.upcomingDay && (
              <Button size="sm" onClick={handleStartNextWorkout} disabled={startingWorkout}>
                <Play className="h-3 w-3 fill-current" />
                Begin
              </Button>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-7 min-w-0 p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">Weekly Volume ({unit})</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Completed working sets only
              </p>
            </div>
            <Link
              href="/analytics"
              className="text-xs font-medium text-[var(--accent-fg)] hover:underline shrink-0"
            >
              Open Analytics
            </Link>
          </div>

          <div className="h-60 sm:h-72 w-full min-w-0">
            {volumeSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={volumeSeries}>
                  <defs>
                    <linearGradient id="volFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={CHART_COLORS.accent} stopOpacity={0.28} />
                      <stop offset="95%" stopColor={CHART_COLORS.accent} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="period"
                    stroke="var(--chart-axis)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => v.slice(5)}
                  />
                  <YAxis
                    stroke="var(--chart-axis)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelStyle={TOOLTIP_LABEL_STYLE}
                    formatter={(val: unknown) => [
                      `${Number(val).toLocaleString()} ${unit}`,
                      "Volume",
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="displayVolume"
                    name={`Volume (${unit})`}
                    stroke={CHART_COLORS.accent}
                    strokeWidth={2.2}
                    fillOpacity={1}
                    fill="url(#volFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[var(--text-muted)]">
                Complete a session to plot volume trends.
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Secondary 3-Column Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 animate-enter stagger-3">
        <Card className="lg:col-span-4 min-w-0 p-4 sm:p-5">
          <h2 className="text-sm font-bold">Sessions Per Week</h2>
          <p className="text-xs text-[var(--text-muted)] mb-4">Weekly consistency</p>
          <div className="h-52 sm:h-56 w-full min-w-0">
            {volumeSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volumeSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="period"
                    stroke="var(--chart-axis)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => v.slice(5)}
                  />
                  <YAxis
                    stroke="var(--chart-axis)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                  <Bar
                    dataKey="workouts"
                    name="Sessions"
                    fill={CHART_COLORS.emerald}
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[var(--text-muted)]">
                No sessions yet.
              </div>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-4 min-w-0 p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold">Strength Curve</h2>
              <p className="text-xs text-[var(--text-muted)]">Top weight &amp; Est. 1RM</p>
            </div>
            {data.charts.topExercises.length > 0 && (
              <Select
                className="w-full sm:w-36 !py-1 text-xs"
                value={selectedExId}
                onChange={(e) => setSelectedExId(e.target.value)}
              >
                {data.charts.topExercises.map((ex) => (
                  <option key={ex.exerciseId} value={ex.exerciseId}>
                    {ex.exerciseName}
                  </option>
                ))}
              </Select>
            )}
          </div>
          <div className="h-52 sm:h-56 w-full min-w-0">
            {progressionSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={progressionSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    stroke="var(--chart-axis)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => v.slice(5)}
                  />
                  <YAxis
                    stroke="var(--chart-axis)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    domain={["auto", "auto"]}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line
                    type="monotone"
                    dataKey="displayWeight"
                    name={`Max (${unit})`}
                    stroke={CHART_COLORS.slateBlue}
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="displayE1rm"
                    name={`Est. 1RM (${unit})`}
                    stroke={CHART_COLORS.accent}
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={{ r: 2.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[var(--text-muted)]">
                Log sets to plot strength progression.
              </div>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-4 min-w-0 p-4 sm:p-5">
          <h2 className="text-sm font-bold">Direct Sets by Muscle</h2>
          <p className="text-xs text-[var(--text-muted)] mb-4">Primary target working sets</p>
          <div className="h-52 sm:h-56 w-full min-w-0">
            {data.charts.muscleGroups.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.charts.muscleGroups.slice(0, 7)}
                  layout="vertical"
                  margin={{ left: 6 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                  <XAxis
                    type="number"
                    stroke="var(--chart-axis)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    dataKey="name"
                    type="category"
                    stroke="var(--chart-axis)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={76}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                  <Bar dataKey="directSets" name="Direct Sets" radius={[0, 4, 4, 0]}>
                    {data.charts.muscleGroups.slice(0, 7).map((entry, idx) => (
                      <Cell
                        key={entry.slug}
                        fill={MUSCLE_PALETTE[idx % MUSCLE_PALETTE.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[var(--text-muted)]">
                No muscle data yet.
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Recent Personal Records Table */}
      <Card className="overflow-hidden animate-enter stagger-4">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[var(--warning-fg)]" />
            <h2 className="text-sm font-bold">Recent Personal Records</h2>
          </div>
          <Link
            href="/records"
            className="text-xs font-medium text-[var(--accent-fg)] hover:underline"
          >
            View all
          </Link>
        </div>

        {data.recentPersonalRecords.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-[var(--border-subtle)]">
            {data.recentPersonalRecords.map((pr) => (
              <div
                key={pr.id}
                className="bg-[var(--bg-surface)] px-5 py-3.5 flex items-center justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{pr.exerciseName}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <Badge variant="neutral" className="capitalize">
                      {pr.recordType.replace(/_/g, " ")}
                    </Badge>
                    <span className="text-[11px] text-[var(--text-muted)] truncate">
                      {pr.contextValue}
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0 ml-3">
                  <span className="text-sm font-bold text-[var(--positive-fg)] tabular-nums">
                    {pr.recordType === "best_reps_at_weight"
                      ? `${pr.value} reps`
                      : displayWeight(pr.value)}
                  </span>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    {format(new Date(pr.achievedAt), "MMM d")}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="p-5 text-sm text-[var(--text-secondary)]">
            Complete sets in a workout session to establish personal records.
          </p>
        )}
      </Card>
    </div>
  );
}
