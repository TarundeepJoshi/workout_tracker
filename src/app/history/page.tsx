"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  Layers,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { useApp } from "@/components/providers/AppContext";
import { Badge, Button, Card, Input, LoadingSpinner, Select } from "@/components/ui/Primitives";
import { format } from "date-fns";

interface HistorySet {
  id: string;
  setNumber: number;
  weightKg: number | null;
  reps: number | null;
  rir: number | null;
  isWarmup: boolean;
  completed: boolean;
  volumeKg: number;
}

interface HistoryExercise {
  id: string;
  exerciseId: string | null;
  exerciseNameSnapshot: string;
  topWeightKg: number;
  sets: HistorySet[];
}

interface HistorySession {
  id: string;
  sessionName: string;
  planName: string | null;
  planVersionNumber: number | null;
  startedAt: string;
  completedAt: string | null;
  updatedAt: string;
  status: string;
  notes: string;
  durationMinutes: number | null;
  totalVolumeKg: number;
  totalCompletedSets: number;
  exercises: HistoryExercise[];
}

export default function HistoryPage() {
  const { displayWeight, convertWeightValue, inputToKg, unit } = useApp();
  const [sessions, setSessions] = useState<HistorySession[]>([]);
  const [plans, setPlans] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [planFilter, setPlanFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("completed");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [editWeight, setEditWeight] = useState("");
  const [editReps, setEditReps] = useState("");
  const [compareIds, setCompareIds] = useState<string[]>([]);

  async function loadHistory() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (planFilter) params.set("planId", planFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const [hist, planList] = await Promise.all([
        apiFetch<HistorySession[]>(`/api/v1/workout-history?${params.toString()}`),
        apiFetch<Array<{ id: string; name: string }>>("/api/v1/workout-plans"),
      ]);
      setSessions(hist);
      setPlans(planList);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, planFilter, statusFilter, startDate, endDate]);

  async function handleSaveSetEdit(setId: string) {
    const weightKg = editWeight === "" ? null : inputToKg(Number(editWeight));
    const reps = editReps === "" ? null : Number(editReps);
    await apiFetch(`/api/v1/workout-sets/${setId}`, {
      method: "PUT",
      body: JSON.stringify({ weightKg, reps, completed: true }),
    });
    setEditingSetId(null);
    await loadHistory();
  }

  async function handleDeleteSession(id: string, name: string) {
    if (!confirm(`Delete "${name}" from history? PRs will automatically recalculate.`)) return;
    await apiFetch(`/api/v1/workout-sessions/${id}`, { method: "DELETE" });
    setCompareIds((prev) => prev.filter((c) => c !== id));
    await loadHistory();
  }

  function toggleCompare(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  const comparedSessions =
    compareIds.length === 2
      ? [
          sessions.find((s) => s.id === compareIds[0]),
          sessions.find((s) => s.id === compareIds[1]),
        ].filter((s): s is HistorySession => Boolean(s))
      : [];

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Session Archive
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5">Workout History</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Immutable session snapshots pinned to their exact plan version, with inline editing and comparison.
          </p>
        </div>
        {compareIds.length > 0 && (
          <Button variant="secondary" size="sm" onClick={() => setCompareIds([])}>
            Clear Comparison ({compareIds.length}/2)
          </Button>
        )}
      </div>

      <Card className="p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-[var(--text-muted)]" />
            <Input
              placeholder="Search workout or exercise..."
              className="!pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}>
            <option value="">All Plans</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="completed">Completed</option>
            <option value="in_progress">In Progress</option>
            <option value="abandoned">Abandoned</option>
          </Select>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            title="Start Date"
          />
          <Input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            title="End Date"
          />
        </div>
      </Card>

      {comparedSessions.length === 2 && (
        <Card className="p-5 border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4 text-[var(--accent-fg)]" />
              Session Comparison
            </h2>
            <Button size="sm" variant="ghost" onClick={() => setCompareIds([])}>
              Close
            </Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {comparedSessions.map((cs) => (
              <div
                key={cs.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5"
              >
                <div>
                  <p className="font-bold text-sm">{cs.sessionName}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {format(new Date(cs.startedAt), "MMM d, yyyy")} ·{" "}
                    {cs.durationMinutes ?? "—"} min
                  </p>
                </div>
                <div className="flex gap-2 text-xs font-mono">
                  <Badge variant="green">{displayWeight(cs.totalVolumeKg)} vol</Badge>
                  <Badge variant="neutral">{cs.totalCompletedSets} sets</Badge>
                </div>
                <div className="space-y-1 pt-2 border-t border-[var(--border-subtle)]">
                  {cs.exercises.map((ex) => (
                    <div key={ex.id} className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">
                        {ex.exerciseNameSnapshot}
                      </span>
                      <span className="font-mono font-semibold">
                        Top: {displayWeight(ex.topWeightKg)} (
                        {ex.sets.filter((s) => s.completed).length} sets)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {loading ? (
        <LoadingSpinner label="Loading workout history" />
      ) : sessions.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <CalendarClock className="h-9 w-9 text-[var(--text-muted)] mx-auto" />
          <h2 className="text-base font-bold">No workout records match your filters</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Complete a workout session to review detailed set-by-set history here.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {sessions.map((sess) => {
            const isOpen = expanded[sess.id] ?? false;
            const isSelectedForCompare = compareIds.includes(sess.id);

            return (
              <Card key={sess.id} className="overflow-hidden">
                <div
                  onClick={() =>
                    setExpanded((prev) => ({ ...prev, [sess.id]: !isOpen }))
                  }
                  className="p-3.5 sm:p-4 md:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3 cursor-pointer hover:bg-[var(--bg-surface-2)]/50 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="text-xs font-semibold text-[var(--accent-fg)]">
                        {format(new Date(sess.startedAt), "EEE, MMM d, yyyy")}
                      </span>
                      {sess.planName && (
                        <Badge variant="neutral" className="max-w-full truncate">
                          <Layers className="h-3 w-3 shrink-0" />
                          <span className="truncate">{sess.planName}</span>
                          {sess.planVersionNumber ? ` v${sess.planVersionNumber}` : ""}
                        </Badge>
                      )}
                      <Badge variant={sess.status === "completed" ? "green" : "amber"}>
                        {sess.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <h2 className="text-base md:text-lg font-bold tracking-tight truncate">
                      {sess.sessionName}
                    </h2>
                    <div className="flex flex-wrap gap-1.5 text-xs text-[var(--text-secondary)]">
                      {sess.exercises.slice(0, 4).map((e) => (
                        <span
                          key={e.id}
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2 py-0.5 max-w-full truncate"
                        >
                          {e.exerciseNameSnapshot}:{" "}
                          <strong className="text-[var(--text-primary)]">
                            {e.topWeightKg > 0 ? displayWeight(e.topWeightKg) : "BW"}
                          </strong>
                        </span>
                      ))}
                      {sess.exercises.length > 4 && (
                        <span className="text-[var(--text-muted)]">
                          +{sess.exercises.length - 4} more
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-3 pt-2 md:pt-0 border-t md:border-t-0 border-[var(--border-subtle)] shrink-0">
                    <div className="text-left md:text-right font-mono text-xs">
                      <p className="font-bold text-sm text-[var(--positive-fg)]">
                        {displayWeight(sess.totalVolumeKg)}
                      </p>
                      <p className="text-[var(--text-muted)] flex items-center md:justify-end gap-1">
                        <Clock className="h-3 w-3" />
                        {sess.durationMinutes ?? "—"}m · {sess.totalCompletedSets} sets
                      </p>
                    </div>

                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        size="sm"
                        variant={isSelectedForCompare ? "primary" : "ghost"}
                        onClick={() => toggleCompare(sess.id)}
                        title="Compare two sessions"
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-[var(--danger-fg)]"
                        onClick={() => handleDeleteSession(sess.id, sess.sessionName)}
                        title="Delete session"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                      <button
                        type="button"
                        onClick={() =>
                          setExpanded((prev) => ({ ...prev, [sess.id]: !isOpen }))
                        }
                        className="p-1.5 text-[var(--text-muted)] cursor-pointer"
                        aria-label="Toggle session details"
                      >
                        {isOpen ? (
                          <ChevronUp className="h-5 w-5" />
                        ) : (
                          <ChevronDown className="h-5 w-5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {isOpen && (
                  <div className="px-4 md:px-5 pb-5 pt-3 border-t border-[var(--border-subtle)] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                      <span>
                        Last updated: {format(new Date(sess.updatedAt), "MMM d, yyyy HH:mm")}
                      </span>
                      {sess.notes && (
                        <span className="italic text-[var(--text-secondary)]">
                          Note: &ldquo;{sess.notes}&rdquo;
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {sess.exercises.map((ex) => (
                        <div
                          key={ex.id}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3.5 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold">{ex.exerciseNameSnapshot}</h3>
                            <span className="text-xs font-mono text-[var(--text-secondary)]">
                              {ex.sets.filter((s) => s.completed && !s.isWarmup).length} sets
                            </span>
                          </div>

                          <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg overflow-hidden">
                            {ex.sets.map((s) => {
                              const isEditing = editingSetId === s.id;
                              return (
                                <div
                                  key={s.id}
                                  className="flex items-center justify-between text-xs bg-[var(--bg-surface)] px-3 py-2"
                                >
                                  {isEditing ? (
                                    <div className="flex flex-wrap items-center gap-1.5 w-full">
                                      <span className="font-mono text-[var(--text-muted)]">
                                        #{s.setNumber}
                                      </span>
                                      <Input
                                        type="number"
                                        step="0.5"
                                        className="!py-1 !w-20 text-xs"
                                        value={editWeight}
                                        onChange={(e) => setEditWeight(e.target.value)}
                                        placeholder={unit}
                                      />
                                      <span>×</span>
                                      <Input
                                        type="number"
                                        className="!py-1 !w-16 text-xs"
                                        value={editReps}
                                        onChange={(e) => setEditReps(e.target.value)}
                                        placeholder="reps"
                                      />
                                      <Button
                                        size="sm"
                                        onClick={() => handleSaveSetEdit(s.id)}
                                      >
                                        <Save className="h-3 w-3" />
                                      </Button>
                                    </div>
                                  ) : (
                                    <>
                                      <span className="font-mono text-[var(--text-secondary)]">
                                        {s.isWarmup ? "Warmup" : `Set ${s.setNumber}`}
                                      </span>
                                      <div className="flex items-center gap-2.5">
                                        <span className="font-mono font-semibold">
                                          {displayWeight(s.weightKg)} × {s.reps ?? 0} reps
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingSetId(s.id);
                                            setEditWeight(
                                              s.weightKg !== null
                                                ? String(convertWeightValue(s.weightKg) ?? 0)
                                                : ""
                                            );
                                            setEditReps(s.reps !== null ? String(s.reps) : "");
                                          }}
                                          className="text-[var(--text-muted)] hover:text-[var(--accent-fg)] cursor-pointer"
                                          title="Edit historical set"
                                        >
                                          <Edit3 className="h-3 w-3" />
                                        </button>
                                      </div>
                                    </>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
