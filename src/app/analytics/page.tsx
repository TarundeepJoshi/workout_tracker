"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Info, TrendingUp } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { useApp } from "@/components/providers/AppContext";
import { Badge, Card, Input, LoadingSpinner, Select } from "@/components/ui/Primitives";
import {
  CHART_COLORS,
  TOOLTIP_LABEL_STYLE,
  TOOLTIP_STYLE,
} from "@/components/charts/chartTheme";

interface AnalyticsResponse {
  timeframe: string;
  timezone: string;
  summary: {
    totalWorkouts: number;
    totalVolumeKg: number;
    totalSets: number;
    totalReps: number;
    avgSessionVolumeKg: number;
  };
  timeSeries: Array<{
    period: string;
    volumeKg: number;
    workouts: number;
    sets: number;
    reps: number;
    avgSessionVolumeKg: number;
  }>;
  muscleGroups: Array<{
    slug: string;
    name: string;
    directSets: number;
    indirectSets: number;
    effectiveWeightedSets: number;
    directVolumeKg: number;
    sessionsTrained: number;
    heads: Array<{ head: string; sets: number }>;
  }>;
  topExercises: Array<{
    exerciseId: string;
    exerciseName: string;
    sessionsCount: number;
    setsCount: number;
    volumeKg: number;
    maxWeightKg: number;
    bestE1rmKg: number | null;
  }>;
}

export default function AnalyticsPage() {
  const { convertWeightValue, displayWeight, unit } = useApp();

  const [timeframe, setTimeframe] = useState<"daily" | "weekly" | "monthly" | "yearly" | "custom">(
    "weekly"
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [planId, setPlanId] = useState("");
  const [muscleSlug, setMuscleSlug] = useState("");
  const [exerciseId, setExerciseId] = useState("");

  const [plans, setPlans] = useState<Array<{ id: string; name: string }>>([]);
  const [muscles, setMuscles] = useState<Array<{ id: string; name: string; slug: string }>>([]);
  const [exercises, setExercises] = useState<Array<{ id: string; name: string }>>([]);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<Array<{ id: string; name: string }>>("/api/v1/workout-plans"),
      apiFetch<Array<{ id: string; name: string; slug: string }>>("/api/v1/muscle-groups"),
      apiFetch<Array<{ id: string; name: string }>>("/api/v1/exercises"),
    ]).then(([p, m, e]) => {
      setPlans(p);
      setMuscles(m);
      setExercises(e);
    });
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ timeframe });
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    if (planId) params.set("planId", planId);
    if (muscleSlug) params.set("muscle", muscleSlug);
    if (exerciseId) params.set("exerciseId", exerciseId);

    apiFetch<AnalyticsResponse>(`/api/v1/analytics/overview?${params.toString()}`)
      .then(setData)
      .finally(() => setLoading(false));
  }, [timeframe, startDate, endDate, planId, muscleSlug, exerciseId]);

  const seriesData = (data?.timeSeries ?? []).map((t) => ({
    ...t,
    displayVolume: Math.round(convertWeightValue(t.volumeKg) ?? 0),
    displayAvgVol: Math.round(convertWeightValue(t.avgSessionVolumeKg) ?? 0),
  }));

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Performance Reports
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5">Analytics</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Calculated exclusively from completed actual working sets.
          </p>
        </div>

        <div className="grid grid-cols-5 w-full sm:w-auto sm:inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-0.5">
          {(["daily", "weekly", "monthly", "yearly", "custom"] as const).map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer text-center truncate ${
                timeframe === tf
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      <Card className="p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <Select value={planId} onChange={(e) => setPlanId(e.target.value)}>
            <option value="">All Plans</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>

          <Select value={muscleSlug} onChange={(e) => setMuscleSlug(e.target.value)}>
            <option value="">All Muscle Groups</option>
            {muscles.map((m) => (
              <option key={m.id} value={m.slug}>
                {m.name}
              </option>
            ))}
          </Select>

          <Select value={exerciseId} onChange={(e) => setExerciseId(e.target.value)}>
            <option value="">All Exercises</option>
            {exercises.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </Select>

          <Input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              if (timeframe !== "custom") setTimeframe("custom");
            }}
            title="Start Date"
          />
          <Input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              if (timeframe !== "custom") setTimeframe("custom");
            }}
            title="End Date"
          />
        </div>
      </Card>

      {loading || !data ? (
        <LoadingSpinner label="Aggregating analytics" />
      ) : (
        <>
          <Card className="overflow-hidden">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
              {[
                { label: "Sessions", val: String(data.summary.totalWorkouts) },
                {
                  label: "Total Volume",
                  val: `${Math.round(convertWeightValue(data.summary.totalVolumeKg) ?? 0).toLocaleString()} ${unit}`,
                },
                {
                  label: "Avg Session",
                  val: `${Math.round(convertWeightValue(data.summary.avgSessionVolumeKg) ?? 0).toLocaleString()} ${unit}`,
                },
                { label: "Working Sets", val: String(data.summary.totalSets) },
                { label: "Total Reps", val: data.summary.totalReps.toLocaleString() },
              ].map((item, idx) => (
                <div
                  key={item.label}
                  className={`p-3.5 sm:p-4 border-[var(--border-subtle)] ${
                    idx % 2 === 0 ? "border-r sm:border-r" : "sm:border-r"
                  } ${idx < 4 ? "border-b lg:border-b-0" : ""} ${
                    idx === 4 ? "col-span-2 sm:col-span-1 lg:border-r-0" : ""
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)] truncate">
                    {item.label}
                  </p>
                  <p className="text-lg sm:text-xl font-bold tabular-nums mt-1 truncate">
                    {item.val}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            <Card className="min-w-0 p-4 sm:p-5">
              <h2 className="text-sm font-bold">Training Volume ({unit})</h2>
              <p className="text-xs text-[var(--text-muted)] mb-4 capitalize">
                {timeframe} volume accumulation
              </p>
              <div className="h-60 sm:h-72 w-full min-w-0">
                {seriesData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={seriesData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis
                        dataKey="period"
                        stroke="var(--chart-axis)"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        stroke="var(--chart-axis)"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                      <Area
                        type="monotone"
                        dataKey="displayVolume"
                        name={`Volume (${unit})`}
                        stroke={CHART_COLORS.accent}
                        fill={CHART_COLORS.accent}
                        fillOpacity={0.18}
                        strokeWidth={2.2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-[var(--text-muted)]">
                    No data for selected filters.
                  </div>
                )}
              </div>
            </Card>

            <Card className="min-w-0 p-4 sm:p-5">
              <h2 className="text-sm font-bold">Sessions &amp; Working Sets</h2>
              <p className="text-xs text-[var(--text-muted)] mb-4 capitalize">
                {timeframe} frequency and set volume
              </p>
              <div className="h-60 sm:h-72 w-full min-w-0">
                {seriesData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={seriesData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis
                        dataKey="period"
                        stroke="var(--chart-axis)"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        stroke="var(--chart-axis)"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar
                        dataKey="workouts"
                        name="Workouts"
                        fill={CHART_COLORS.emerald}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="sets"
                        name="Working Sets"
                        fill={CHART_COLORS.slateBlue}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-[var(--text-muted)]">
                    No data for selected filters.
                  </div>
                )}
              </div>
            </Card>
          </div>

          <Card className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[var(--accent-fg)]" />
                  Muscle-Group Training Breakdown
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Separates direct primary-target sets from indirect assisting-muscle sets (weighted 0.5×).
                </p>
              </div>
              <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                <Info className="h-3.5 w-3.5" />
                Timezone: {data.timezone}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-6 min-w-0 h-64 sm:h-72 w-full">
                {data.muscleGroups.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.muscleGroups}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                      <XAxis
                        dataKey="name"
                        stroke="var(--chart-axis)"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        stroke="var(--chart-axis)"
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar
                        dataKey="directSets"
                        name="Direct Sets"
                        stackId="a"
                        fill={CHART_COLORS.accent}
                      />
                      <Bar
                        dataKey="indirectSets"
                        name="Assisting Sets"
                        stackId="a"
                        fill={CHART_COLORS.muted}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-sm text-[var(--text-muted)]">
                    No muscle-group volume recorded yet.
                  </div>
                )}
              </div>

              <div className="lg:col-span-6 min-w-0">
                {/* Mobile Card Breakdown */}
                <div className="md:hidden divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg overflow-hidden">
                  {data.muscleGroups.map((mg) => (
                    <div key={mg.slug} className="p-3 bg-[var(--bg-surface-2)]/40 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{mg.name}</span>
                        <span className="font-mono font-semibold text-[var(--positive-fg)]">
                          {displayWeight(mg.directVolumeKg)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)] font-mono">
                        <span className="text-[var(--accent-fg)] font-semibold">{mg.directSets} direct</span>
                        <span>{mg.indirectSets} assist</span>
                        <span>{mg.effectiveWeightedSets} eff.</span>
                        <span>{mg.sessionsTrained} sess</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                      <th className="py-2 pr-3">Muscle Group</th>
                      <th className="py-2 px-2">Direct</th>
                      <th className="py-2 px-2">Assisting</th>
                      <th className="py-2 px-2">Effective</th>
                      <th className="py-2 px-2">Sessions</th>
                      <th className="py-2 pl-2 text-right">Direct Vol</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {data.muscleGroups.map((mg) => (
                      <tr key={mg.slug}>
                        <td className="py-2.5 pr-3">
                          <span className="font-semibold block">{mg.name}</span>
                          {mg.heads.length > 0 && (
                            <span className="text-[10px] text-[var(--text-muted)]">
                              {mg.heads.map((h) => `${h.head} (${h.sets})`).join(" · ")}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 font-mono font-bold text-[var(--accent-fg)]">
                          {mg.directSets}
                        </td>
                        <td className="py-2.5 px-2 font-mono text-[var(--text-secondary)]">
                          {mg.indirectSets}
                        </td>
                        <td className="py-2.5 px-2 font-mono">{mg.effectiveWeightedSets}</td>
                        <td className="py-2.5 px-2 font-mono">{mg.sessionsTrained}</td>
                        <td className="py-2.5 pl-2 text-right font-mono">
                          {displayWeight(mg.directVolumeKg)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-4 sm:p-5 space-y-3 min-w-0">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[var(--positive-fg)]" />
              <h2 className="text-sm font-bold">Exercise Performance &amp; Progression</h2>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg overflow-hidden">
              {data.topExercises.map((ex) => (
                <Link
                  key={ex.exerciseId}
                  href={`/exercises/${ex.exerciseId}`}
                  className="block p-3 bg-[var(--bg-surface-2)]/40 hover:bg-[var(--bg-surface-2)] space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--accent-fg)] truncate">
                      {ex.exerciseName}
                    </span>
                    <span className="font-mono font-semibold text-[var(--positive-fg)] shrink-0">
                      {displayWeight(ex.volumeKg)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] font-mono">
                    <span>
                      {ex.sessionsCount} sess · {ex.setsCount} sets · Max {displayWeight(ex.maxWeightKg)}
                    </span>
                    {ex.bestE1rmKg !== null && (
                      <Badge variant="amber">{displayWeight(ex.bestE1rmKg)} est.</Badge>
                    )}
                  </div>
                </Link>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Exercise</th>
                    <th className="py-2 px-2">Sessions</th>
                    <th className="py-2 px-2">Working Sets</th>
                    <th className="py-2 px-2">Max Weight</th>
                    <th className="py-2 px-2">Est. 1RM (Epley)</th>
                    <th className="py-2 pl-2 text-right">Total Volume</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.topExercises.map((ex) => (
                    <tr
                      key={ex.exerciseId}
                      className="hover:bg-[var(--bg-surface-2)]/60 transition-colors"
                    >
                      <td className="py-2.5 pr-3">
                        <Link
                          href={`/exercises/${ex.exerciseId}`}
                          className="font-semibold text-[var(--accent-fg)] hover:underline"
                        >
                          {ex.exerciseName}
                        </Link>
                      </td>
                      <td className="py-2.5 px-2 font-mono">{ex.sessionsCount}</td>
                      <td className="py-2.5 px-2 font-mono">{ex.setsCount}</td>
                      <td className="py-2.5 px-2 font-mono font-semibold">
                        {displayWeight(ex.maxWeightKg)}
                      </td>
                      <td className="py-2.5 px-2 font-mono">
                        {ex.bestE1rmKg !== null ? (
                          <Badge variant="amber">{displayWeight(ex.bestE1rmKg)} est.</Badge>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono font-semibold text-[var(--positive-fg)]">
                        {displayWeight(ex.volumeKg)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
