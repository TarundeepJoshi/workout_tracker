"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowLeft, Award, Info } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { useApp } from "@/components/providers/AppContext";
import { Badge, Card, LoadingSpinner } from "@/components/ui/Primitives";
import {
  CHART_COLORS,
  TOOLTIP_LABEL_STYLE,
  TOOLTIP_STYLE,
} from "@/components/charts/chartTheme";
import { format } from "date-fns";

interface ExerciseDetail {
  id: string;
  name: string;
  description: string;
  equipment: string;
  movementPattern: string;
  category: string;
  instructions: string;
  imageUrl: string | null;
  primaryMuscle: { muscleName: string; headFocus: string } | null;
  secondaryMuscles: Array<{ muscleName: string; headFocus: string }>;
}

interface ProgressionPoint {
  sessionId: string;
  date: string;
  maxWeightKg: number;
  bestE1rmKg: number | null;
  totalVolumeKg: number;
  totalReps: number;
  setsCount: number;
  bestSetLabel: string;
}

interface PRItem {
  id: string;
  exerciseId: string;
  recordType: string;
  value: number;
  contextValue: string;
  achievedAt: string;
}

export default function ExerciseProgressionPage() {
  const params = useParams<{ exerciseId: string }>();
  const { convertWeightValue, displayWeight, unit } = useApp();
  const [exercise, setExercise] = useState<ExerciseDetail | null>(null);
  const [progression, setProgression] = useState<ProgressionPoint[]>([]);
  const [prs, setPrs] = useState<PRItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params.exerciseId) return;
    Promise.all([
      apiFetch<ExerciseDetail>(`/api/v1/exercises/${params.exerciseId}`),
      apiFetch<ProgressionPoint[]>(
        `/api/v1/analytics/exercise-progression/${params.exerciseId}`
      ),
      apiFetch<PRItem[]>("/api/v1/personal-records"),
    ])
      .then(([ex, prog, allPrs]) => {
        setExercise(ex);
        setProgression(prog);
        setPrs(allPrs.filter((p) => p.exerciseId === ex.id));
      })
      .finally(() => setLoading(false));
  }, [params.exerciseId]);

  if (loading || !exercise) {
    return <LoadingSpinner label="Loading exercise progression" />;
  }

  const chartData = progression.map((p) => ({
    ...p,
    displayMaxWeight: convertWeightValue(p.maxWeightKg) ?? 0,
    displayE1rm: p.bestE1rmKg !== null ? convertWeightValue(p.bestE1rmKg) : null,
    displayVolume: Math.round(convertWeightValue(p.totalVolumeKg) ?? 0),
  }));

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex items-center gap-3">
        <Link
          href="/exercises"
          className="p-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{exercise.name}</h1>
          <p className="text-xs text-[var(--text-muted)] capitalize">
            {exercise.equipment} · {exercise.movementPattern.replace(/_/g, " ")} ·{" "}
            {exercise.category}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <Card className="lg:col-span-7 min-w-0 p-4 sm:p-5 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Profile &amp; Execution
          </h2>
          {exercise.imageUrl && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[#13151a] p-2 overflow-hidden">
              <img
                src={exercise.imageUrl}
                alt={`${exercise.name} form and muscle diagram`}
                className="w-full max-h-52 object-contain mx-auto"
              />
            </div>
          )}
          <p className="text-sm text-[var(--text-primary)]">{exercise.description}</p>
          {exercise.instructions && (
            <p className="text-xs text-[var(--text-secondary)] rounded-lg bg-[var(--bg-surface-2)] p-3 border border-[var(--border-subtle)]">
              <strong>Form cues:</strong> {exercise.instructions}
            </p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {exercise.primaryMuscle && (
              <Badge variant="green">
                Primary: {exercise.primaryMuscle.muscleName}
                {exercise.primaryMuscle.headFocus
                  ? ` — ${exercise.primaryMuscle.headFocus}`
                  : ""}
              </Badge>
            )}
            {exercise.secondaryMuscles.map((sm) => (
              <Badge key={sm.muscleName} variant="neutral">
                Assisting: {sm.muscleName}
              </Badge>
            ))}
          </div>
          <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 shrink-0" />
            Muscle-head emphasis is descriptive; compound lifts recruit multiple muscles simultaneously.
          </p>
        </Card>

        <Card className="lg:col-span-5 min-w-0 p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[var(--warning-fg)]" />
            <h2 className="text-sm font-bold">Personal Records</h2>
          </div>
          {prs.length > 0 ? (
            <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg overflow-hidden">
              {prs.map((pr) => (
                <div
                  key={pr.id}
                  className="flex items-center justify-between bg-[var(--bg-surface-2)]/60 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-xs font-semibold capitalize">
                      {pr.recordType.replace(/_/g, " ")}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">{pr.contextValue}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-[var(--positive-fg)] tabular-nums">
                      {pr.recordType === "best_reps_at_weight"
                        ? `${pr.value} reps`
                        : displayWeight(pr.value)}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      {format(new Date(pr.achievedAt), "MMM d, yyyy")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">
              No personal records recorded yet.
            </p>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        <Card className="min-w-0 p-4 sm:p-5">
          <h3 className="text-sm font-bold">Max Weight &amp; Estimated 1RM ({unit})</h3>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Epley estimate: Weight × (1 + Reps / 30) for 1–15 reps. Estimate only.
          </p>
          <div className="h-60 sm:h-64 w-full min-w-0">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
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
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Line
                    type="monotone"
                    dataKey="displayMaxWeight"
                    name={`Max Weight (${unit})`}
                    stroke={CHART_COLORS.slateBlue}
                    strokeWidth={2.2}
                    dot={{ r: 3.5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="displayE1rm"
                    name={`Est. 1RM (${unit})`}
                    stroke={CHART_COLORS.accent}
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[var(--text-muted)]">
                No logged sessions yet for {exercise.name}.
              </div>
            )}
          </div>
        </Card>

        <Card className="min-w-0 p-4 sm:p-5">
          <h3 className="text-sm font-bold">Total Volume Over Time ({unit})</h3>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Sum of completed working sets (Weight × Reps)
          </p>
          <div className="h-60 sm:h-64 w-full min-w-0">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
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
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                  <Area
                    type="monotone"
                    dataKey="displayVolume"
                    name={`Volume (${unit})`}
                    stroke={CHART_COLORS.emerald}
                    fill={CHART_COLORS.emerald}
                    fillOpacity={0.18}
                    strokeWidth={2.2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[var(--text-muted)]">
                No volume history yet.
              </div>
            )}
          </div>
        </Card>

        <Card className="min-w-0 p-4 sm:p-5 lg:col-span-2">
          <h3 className="text-sm font-bold">Total Reps &amp; Session Log</h3>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Working reps completed and best set per session
          </p>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-7 min-w-0 h-52 sm:h-56 w-full">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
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
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                    <Bar
                      dataKey="totalReps"
                      name="Total Reps"
                      fill={CHART_COLORS.violet}
                      radius={[5, 5, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-[var(--text-muted)]">
                  No rep data yet.
                </div>
              )}
            </div>
            <div className="lg:col-span-5 min-w-0 max-h-56 overflow-y-auto divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg">
              {progression
                .slice()
                .reverse()
                .map((p) => (
                  <div
                    key={p.sessionId}
                    className="flex items-center justify-between bg-[var(--bg-surface-2)]/50 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold">{p.date}</span>
                      <span className="text-[var(--text-muted)] ml-2">{p.setsCount} sets</span>
                    </div>
                    <div className="text-right font-mono">
                      <span className="text-[var(--accent-fg)] font-semibold">
                        {p.bestSetLabel}
                      </span>
                      <span className="text-[var(--text-muted)] ml-2">
                        ({displayWeight(p.totalVolumeKg)})
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
