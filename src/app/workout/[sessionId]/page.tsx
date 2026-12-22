"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Timer,
  Trash2,
  XCircle,
} from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { useApp } from "@/components/providers/AppContext";
import { Badge, Button, Card, Input, LoadingSpinner } from "@/components/ui/Primitives";
import { format } from "date-fns";

interface WorkoutSetItem {
  id: string;
  sessionExerciseId: string;
  setNumber: number;
  weightKg: number | null;
  reps: number | null;
  rir: number | null;
  rpe: number | null;
  restSeconds: number | null;
  isWarmup: boolean;
  completed: boolean;
  volumeKg: number;
}

interface SessionExerciseItem {
  id: string;
  exerciseId: string | null;
  exerciseNameSnapshot: string;
  sequenceOrder: number;
  plannedSetsSnapshot: number;
  minRepsSnapshot: number;
  maxRepsSnapshot: number;
  restSecondsSnapshot: number | null;
  status: string;
  notes: string;
  equipment: string;
  imageUrl?: string | null;
  instructions?: string;
  muscles: Array<{ role: string; muscleName: string; headFocus: string }>;
  sets: WorkoutSetItem[];
  personalRecords: Array<{ recordType: string; value: number; contextValue: string }>;
  previousPerformance: {
    date: string;
    totalVolume: number;
    bestSetWeight: number;
    bestSetReps: number;
    sets: Array<{ setNumber: number; weightKg: number | null; reps: number | null }>;
  } | null;
}

interface SessionDetail {
  id: string;
  sessionName: string;
  planName: string | null;
  planVersionNumber: number | null;
  startedAt: string;
  completedAt: string | null;
  status: string;
  notes: string;
  totalVolumeKg: number;
  totalCompletedSets: number;
  exercises: SessionExerciseItem[];
}

interface NewlyAchievedPR {
  exerciseId: string;
  exerciseName: string;
  recordType: string;
  value: number;
  previousValue: number | null;
  contextValue: string;
}

function playBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch {
    // Ignore audio context errors on restricted browsers
  }
}

export default function LiveWorkoutSessionPage() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const { unit, convertWeightValue, inputToKg, displayWeight } = useApp();

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [elapsedSec, setElapsedSec] = useState(0);
  const [sessionNotes, setSessionNotes] = useState("");

  const [restRemaining, setRestRemaining] = useState<number>(0);
  const [restInitial, setRestInitial] = useState<number>(120);
  const [restRunning, setRestRunning] = useState<boolean>(false);
  const [autoStartRest, setAutoStartRest] = useState<boolean>(true);

  const [summaryModal, setSummaryModal] = useState<{
    session: SessionDetail;
    newPersonalRecords: NewlyAchievedPR[];
  } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [guideModal, setGuideModal] = useState<{
    name: string;
    imageUrl: string;
    instructions: string;
  } | null>(null);

  const debounceTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const loadSession = useCallback(async () => {
    if (!params.sessionId) return;
    try {
      const detail = await apiFetch<SessionDetail>(
        `/api/v1/workout-sessions/${params.sessionId}`
      );
      setSession(detail);
      setSessionNotes(detail.notes ?? "");
      setExpandedMap((prev) => {
        if (Object.keys(prev).length > 0) return prev;
        const init: Record<string, boolean> = {};
        detail.exercises.forEach((ex, idx) => {
          init[ex.id] = idx < 2;
        });
        return init;
      });
    } finally {
      setLoading(false);
    }
  }, [params.sessionId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  useEffect(() => {
    if (!session || session.status !== "in_progress") return;
    const startMs = new Date(session.startedAt).getTime();
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [session]);

  useEffect(() => {
    if (!restRunning) return;
    const id = setInterval(() => {
      setRestRemaining((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          playBeep();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [restRunning]);

  function startRestTimer(seconds: number) {
    const dur = Math.max(15, seconds || 120);
    setRestInitial(dur);
    setRestRemaining(dur);
    setRestRunning(true);
  }

  function formatDuration(totalSeconds: number) {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    if (h > 0) {
      return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function patchLocalSet(seId: string, setId: string, patch: Partial<WorkoutSetItem>) {
    setSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) =>
          ex.id !== seId
            ? ex
            : {
                ...ex,
                sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
              }
        ),
      };
    });
  }

  async function persistSet(setId: string, payload: Record<string, unknown>) {
    setSaveState("saving");
    try {
      await apiFetch(`/api/v1/workout-sets/${setId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }

  function handleSetInputChange(
    seId: string,
    setItem: WorkoutSetItem,
    field: "weight" | "reps" | "rir" | "rpe",
    rawValue: string
  ) {
    let payload: Record<string, unknown> = {};
    if (field === "weight") {
      const weightKg = rawValue === "" ? null : inputToKg(Number(rawValue));
      patchLocalSet(seId, setItem.id, { weightKg });
      payload = { weightKg };
    } else if (field === "reps") {
      const reps = rawValue === "" ? null : Math.max(0, Math.round(Number(rawValue)));
      patchLocalSet(seId, setItem.id, { reps });
      payload = { reps };
    } else if (field === "rir") {
      const rir = rawValue === "" ? null : Number(rawValue);
      patchLocalSet(seId, setItem.id, { rir });
      payload = { rir };
    } else if (field === "rpe") {
      const rpe = rawValue === "" ? null : Number(rawValue);
      patchLocalSet(seId, setItem.id, { rpe });
      payload = { rpe };
    }

    const key = `${setItem.id}:${field}`;
    const existing = debounceTimers.current.get(key);
    if (existing) clearTimeout(existing);
    debounceTimers.current.set(
      key,
      setTimeout(() => persistSet(setItem.id, payload), 350)
    );
  }

  async function handleToggleComplete(ex: SessionExerciseItem, setItem: WorkoutSetItem) {
    const nextCompleted = !setItem.completed;
    patchLocalSet(ex.id, setItem.id, { completed: nextCompleted });
    await persistSet(setItem.id, {
      weightKg: setItem.weightKg,
      reps: setItem.reps,
      rir: setItem.rir,
      rpe: setItem.rpe,
      isWarmup: setItem.isWarmup,
      completed: nextCompleted,
    });

    if (nextCompleted && autoStartRest && !setItem.isWarmup) {
      startRestTimer(ex.restSecondsSnapshot ?? 120);
    }
  }

  async function handleToggleWarmup(exId: string, setItem: WorkoutSetItem) {
    const nextWarmup = !setItem.isWarmup;
    patchLocalSet(exId, setItem.id, { isWarmup: nextWarmup });
    await persistSet(setItem.id, { isWarmup: nextWarmup });
  }

  async function handleAddSet(ex: SessionExerciseItem) {
    setSaveState("saving");
    try {
      const clientKey = `add-${ex.id}-${ex.sets.length + 1}-${Date.now()}`;
      const created = await apiFetch<WorkoutSetItem>(
        `/api/v1/session-exercises/${ex.id}/sets`,
        {
          method: "POST",
          body: JSON.stringify({ clientKey }),
        }
      );
      setSession((prev) =>
        prev
          ? {
              ...prev,
              exercises: prev.exercises.map((item) =>
                item.id === ex.id
                  ? {
                      ...item,
                      sets: [
                        ...item.sets,
                        {
                          ...created,
                          weightKg:
                            created.weightKg !== null ? Number(created.weightKg) : null,
                          rir: created.rir !== null ? Number(created.rir) : null,
                          rpe: created.rpe !== null ? Number(created.rpe) : null,
                          volumeKg: 0,
                        },
                      ],
                    }
                  : item
              ),
            }
          : prev
      );
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }

  async function handleRemoveSet(exId: string, setId: string) {
    setSaveState("saving");
    try {
      await apiFetch(`/api/v1/workout-sets/${setId}`, { method: "DELETE" });
      setSession((prev) =>
        prev
          ? {
              ...prev,
              exercises: prev.exercises.map((item) =>
                item.id === exId
                  ? { ...item, sets: item.sets.filter((s) => s.id !== setId) }
                  : item
              ),
            }
          : prev
      );
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }

  async function handleSkipExercise(ex: SessionExerciseItem) {
    const nextStatus = ex.status === "skipped" ? "pending" : "skipped";
    await apiFetch(`/api/v1/session-exercises/${ex.id}`, {
      method: "PUT",
      body: JSON.stringify({ status: nextStatus }),
    });
    setSession((prev) =>
      prev
        ? {
            ...prev,
            exercises: prev.exercises.map((item) =>
              item.id === ex.id ? { ...item, status: nextStatus } : item
            ),
          }
        : prev
    );
  }

  async function handleExerciseNotesBlur(exId: string, notes: string) {
    await apiFetch(`/api/v1/session-exercises/${exId}`, {
      method: "PUT",
      body: JSON.stringify({ notes }),
    });
  }

  async function handleFinishWorkout() {
    if (!session) return;
    setFinishing(true);
    try {
      const res = await apiFetch<{
        session: SessionDetail;
        newPersonalRecords: NewlyAchievedPR[];
      }>(`/api/v1/workout-sessions/${session.id}/complete`, {
        method: "POST",
        body: JSON.stringify({ notes: sessionNotes }),
      });
      setSession(res.session);
      setSummaryModal(res);
    } finally {
      setFinishing(false);
    }
  }

  async function handleAbandonWorkout() {
    if (!session) return;
    if (!confirm("Abandon this workout? Abandoned sessions are excluded from analytics.")) return;
    await apiFetch(`/api/v1/workout-sessions/${session.id}/abandon`, { method: "POST" });
    router.push("/workout");
  }

  const liveMetrics = useMemo(() => {
    if (!session) return { completedEx: 0, totalEx: 0, completedSets: 0, liveVolumeKg: 0 };
    let completedEx = 0;
    let completedSets = 0;
    let liveVolumeKg = 0;
    for (const ex of session.exercises) {
      const doneWorking = ex.sets.filter((s) => s.completed && !s.isWarmup);
      if (doneWorking.length > 0 || ex.status === "completed") completedEx += 1;
      completedSets += doneWorking.length;
      for (const s of doneWorking) {
        liveVolumeKg += (s.weightKg ?? 0) * (s.reps ?? 0);
      }
    }
    return {
      completedEx,
      totalEx: session.exercises.length,
      completedSets,
      liveVolumeKg: Math.round(liveVolumeKg * 100) / 100,
    };
  }, [session]);

  function getComparisonBadge(ex: SessionExerciseItem) {
    const doneSets = ex.sets.filter((s) => s.completed && !s.isWarmup && (s.reps ?? 0) > 0);
    if (doneSets.length === 0 || !ex.previousPerformance) return null;

    let bestScore = -1;
    let bestWeight = 0;
    let bestReps = 0;
    for (const s of doneSets) {
      const w = s.weightKg ?? 0;
      const r = s.reps ?? 0;
      const sc = w * (1 + r / 30);
      if (sc > bestScore) {
        bestScore = sc;
        bestWeight = w;
        bestReps = r;
      }
    }

    const prevW = ex.previousPerformance.bestSetWeight;
    const prevR = ex.previousPerformance.bestSetReps;
    const prevScore = prevW * (1 + prevR / 30);

    if (bestScore > prevScore + 0.05) {
      return { variant: "green" as const, text: "New best performance!" };
    }
    if (bestWeight === prevW && bestReps === prevR) {
      return { variant: "accent" as const, text: "Matched your previous performance." };
    }
    return null;
  }

  function getProgressionHint(ex: SessionExerciseItem): string | null {
    const doneWorking = ex.sets.filter((s) => s.completed && !s.isWarmup);
    if (
      doneWorking.length >= ex.plannedSetsSnapshot &&
      doneWorking.every((s) => (s.reps ?? 0) >= ex.maxRepsSnapshot)
    ) {
      return `Advisory: You hit ${ex.maxRepsSnapshot}+ reps across all ${ex.plannedSetsSnapshot} sets — consider +2.5 ${unit} next time.`;
    }
    return null;
  }

  if (loading || !session) {
    return <LoadingSpinner label="Loading workout session" />;
  }

  const restProgress = restInitial > 0 ? Math.min(1, restRemaining / restInitial) : 0;
  const ringCircumference = 2 * Math.PI * 16;

  return (
    <div className="space-y-4 sm:space-y-5 pb-24 sm:pb-28 animate-enter">
      {/* Live Session Header (sticky on tablet/desktop, clean flow on mobile to avoid overlap) */}
      <Card className="md:sticky md:top-14 z-20 p-3 sm:p-4 border-[var(--border-strong)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <Badge variant={session.status === "completed" ? "green" : "accent"}>
                {session.status === "completed" ? "Completed" : "Live"}
              </Badge>
              {session.planName && (
                <span className="text-[11px] sm:text-xs text-[var(--text-muted)] truncate max-w-[180px] sm:max-w-none">
                  {session.planName}
                  {session.planVersionNumber ? ` · v${session.planVersionNumber}` : ""}
                </span>
              )}
              <span
                className={`text-[10px] sm:text-[11px] font-medium px-1.5 sm:px-2 py-0.5 rounded ${
                  saveState === "saved"
                    ? "text-[var(--positive-fg)] bg-[var(--positive-soft)]"
                    : saveState === "saving"
                    ? "text-[var(--warning-fg)] bg-[var(--warning-soft)]"
                    : "text-[var(--danger-fg)] bg-[var(--danger-soft)]"
                }`}
              >
                {saveState === "saved"
                  ? "Saved"
                  : saveState === "saving"
                  ? "Saving..."
                  : "Retry"}
              </span>
            </div>
            <h1 className="text-base sm:text-lg md:text-xl font-bold mt-1 tracking-tight truncate">
              {session.sessionName}
            </h1>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3">
            <div className="flex items-center gap-2.5 sm:gap-4 text-[11px] sm:text-xs font-mono bg-[var(--bg-surface-2)] px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg border border-[var(--border-subtle)]">
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-[var(--accent-fg)]" />
                {formatDuration(elapsedSec)}
              </span>
              <span>
                {liveMetrics.completedEx}/{liveMetrics.totalEx} ex
              </span>
              <span>{liveMetrics.completedSets} sets</span>
              <span className="hidden sm:inline text-[var(--positive-fg)] font-semibold">
                {displayWeight(liveMetrics.liveVolumeKg)} vol
              </span>
            </div>

            {session.status === "in_progress" && (
              <div className="flex items-center gap-1.5 sm:gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-[var(--danger-fg)] !px-2 sm:!px-3"
                  onClick={handleAbandonWorkout}
                  title="Abandon workout"
                >
                  <XCircle className="h-4 w-4" />
                  <span className="hidden sm:inline">Abandon</span>
                </Button>
                <Button
                  size="sm"
                  variant="success"
                  className="sm:h-9 sm:px-4"
                  disabled={finishing}
                  onClick={handleFinishWorkout}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{finishing ? "Finishing..." : "Finish"}</span>
                </Button>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Non-Blocking Rest Timer Strip with Circular Ring */}
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-[var(--bg-surface)]">
        <div className="flex items-center gap-3">
          <div className="relative h-10 w-10 flex items-center justify-center">
            <svg className="h-10 w-10 -rotate-90" viewBox="0 0 40 40">
              <circle
                cx="20"
                cy="20"
                r="16"
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="3"
              />
              <circle
                cx="20"
                cy="20"
                r="16"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringCircumference * (1 - restProgress)}
                className="transition-all duration-300"
              />
            </svg>
            <Timer className="h-4 w-4 text-[var(--accent-fg)] absolute" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Rest Timer
            </p>
            <p className="text-xl font-mono font-bold tabular-nums leading-tight">
              {formatDuration(restRemaining)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setRestRemaining((r) => Math.max(0, r - 15))}
          >
            -15s
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setRestRemaining((r) => r + 15)}
          >
            +15s
          </Button>
          {restRunning ? (
            <Button size="sm" variant="secondary" onClick={() => setRestRunning(false)}>
              <Pause className="h-3.5 w-3.5" /> Pause
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={() => {
                if (restRemaining === 0) setRestRemaining(restInitial);
                setRestRunning(true);
              }}
            >
              <Play className="h-3.5 w-3.5" /> Start
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setRestRunning(false);
              setRestRemaining(0);
            }}
          >
            <SkipForward className="h-3.5 w-3.5" /> Skip
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => startRestTimer(restInitial)}
            title="Reset rest timer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
          <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] ml-2 cursor-pointer">
            <input
              type="checkbox"
              checked={autoStartRest}
              onChange={(e) => setAutoStartRest(e.target.checked)}
            />
            Auto-rest
          </label>
        </div>
      </Card>

      {/* Expandable Exercise Cards */}
      <div className="space-y-4">
        {session.exercises.map((ex, idx) => {
          const isOpen = expandedMap[ex.id] ?? true;
          const completedSetsCount = ex.sets.filter((s) => s.completed && !s.isWarmup).length;
          const compBadge = getComparisonBadge(ex);
          const hint = getProgressionHint(ex);
          const primaryMuscle = ex.muscles.find((m) => m.role === "primary");
          const bestWeightPr = ex.personalRecords.find(
            (p) => p.recordType === "heaviest_weight"
          );

          return (
            <Card
              key={ex.id}
              className={`overflow-hidden ${ex.status === "skipped" ? "opacity-60" : ""}`}
            >
              <div
                onClick={() =>
                  setExpandedMap((prev) => ({ ...prev, [ex.id]: !isOpen }))
                }
                className="p-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--bg-surface-2)]/60 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono text-[var(--text-muted)]">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <h2 className="text-base font-bold truncate">{ex.exerciseNameSnapshot}</h2>
                    {primaryMuscle && (
                      <Badge variant="neutral">{primaryMuscle.muscleName}</Badge>
                    )}
                    {ex.status === "skipped" && <Badge variant="red">Skipped</Badge>}
                    {completedSetsCount >= ex.plannedSetsSnapshot && (
                      <Badge variant="green">
                        <Check className="h-3 w-3" /> Target Hit
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Planned: {ex.plannedSetsSnapshot} ×{" "}
                    {ex.minRepsSnapshot === ex.maxRepsSnapshot
                      ? `${ex.minRepsSnapshot} reps`
                      : `${ex.minRepsSnapshot}–${ex.maxRepsSnapshot} reps`}
                    {" · "}
                    {completedSetsCount} / {ex.sets.length} sets logged
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isOpen ? (
                    <ChevronUp className="h-5 w-5 text-[var(--text-muted)]" />
                  ) : (
                    <ChevronDown className="h-5 w-5 text-[var(--text-muted)]" />
                  )}
                </div>
              </div>

              {isOpen && (
                <div className="px-4 pb-4 pt-3 border-t border-[var(--border-subtle)] space-y-4">
                  {ex.imageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setGuideModal({
                          name: ex.exerciseNameSnapshot,
                          imageUrl: ex.imageUrl!,
                          instructions: ex.instructions ?? "",
                        })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[#13151a] p-2.5 flex items-center gap-3 text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                    >
                      <img
                        src={ex.imageUrl}
                        alt={`${ex.exerciseNameSnapshot} form diagram`}
                        className="w-24 sm:w-28 h-16 object-contain shrink-0 rounded"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-fg)]">
                          Form &amp; Target Muscle Guide
                        </p>
                        <p className="text-xs text-slate-300 line-clamp-2 mt-0.5">
                          {ex.instructions || "Tap to enlarge movement & anatomy diagram."}
                        </p>
                      </div>
                    </button>
                  )}

                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      {ex.previousPerformance ? (
                        <>
                          <p className="text-[var(--text-secondary)]">
                            <strong className="text-[var(--text-primary)]">
                              Previous ({format(new Date(ex.previousPerformance.date), "MMM d")}):
                            </strong>{" "}
                            {ex.previousPerformance.sets
                              .map((ps) => `${displayWeight(ps.weightKg)} × ${ps.reps ?? 0}`)
                              .join(", ")}
                          </p>
                          <p className="text-[var(--text-muted)]">
                            Prev Volume: {displayWeight(ex.previousPerformance.totalVolume)}
                            {bestWeightPr
                              ? ` · Best Weight PR: ${displayWeight(bestWeightPr.value)}`
                              : ""}
                          </p>
                        </>
                      ) : (
                        <p className="text-[var(--text-muted)]">
                          First time logging {ex.exerciseNameSnapshot}.
                        </p>
                      )}
                    </div>

                    {compBadge && (
                      <Badge variant={compBadge.variant}>
                        <Flame className="h-3 w-3" />
                        {compBadge.text}
                      </Badge>
                    )}
                  </div>

                  {hint && (
                    <div className="rounded-lg border border-[var(--positive-border)] bg-[var(--positive-soft)] px-3 py-2 text-xs text-[var(--positive-fg)]">
                      {hint}
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="grid grid-cols-[26px_1fr_1fr_auto] sm:grid-cols-12 gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] px-1">
                      <span className="sm:col-span-1">Set</span>
                      <span className="sm:col-span-3">Weight ({unit})</span>
                      <span className="sm:col-span-2">Reps</span>
                      <span className="hidden sm:block sm:col-span-2">RIR</span>
                      <span className="hidden sm:block sm:col-span-2">Type</span>
                      <span className="sm:col-span-2 text-right pr-1">Done</span>
                    </div>

                    {ex.sets.map((s, sIdx) => (
                      <div
                        key={s.id}
                        className={`rounded-lg border p-2 transition-colors ${
                          s.completed
                            ? "border-[var(--positive-border)] bg-[var(--positive-soft)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-surface-2)]"
                        }`}
                      >
                        <div className="grid grid-cols-[26px_1fr_1fr_auto] sm:grid-cols-12 gap-1.5 sm:gap-2 items-center">
                          <div className="sm:col-span-1 flex items-center justify-center sm:justify-start">
                            <span className="text-xs font-mono font-bold">
                              {s.isWarmup ? "W" : sIdx + 1}
                            </span>
                          </div>

                          <div className="sm:col-span-3 min-w-0">
                            <Input
                              type="number"
                              inputMode="decimal"
                              step="0.5"
                              min="0"
                              placeholder={
                                ex.previousPerformance
                                  ? `${convertWeightValue(ex.previousPerformance.bestSetWeight) ?? 0}`
                                  : "0"
                              }
                              value={
                                s.weightKg !== null
                                  ? convertWeightValue(s.weightKg) ?? ""
                                  : ""
                              }
                              onChange={(e) =>
                                handleSetInputChange(ex.id, s, "weight", e.target.value)
                              }
                              className="!h-10 sm:!h-11 !px-2 text-center font-mono text-sm sm:text-base font-semibold bg-[var(--bg-surface)]"
                            />
                          </div>

                          <div className="sm:col-span-2 min-w-0">
                            <Input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              placeholder={`${ex.minRepsSnapshot}-${ex.maxRepsSnapshot}`}
                              value={s.reps ?? ""}
                              onChange={(e) =>
                                handleSetInputChange(ex.id, s, "reps", e.target.value)
                              }
                              className="!h-10 sm:!h-11 !px-2 text-center font-mono text-sm sm:text-base font-semibold bg-[var(--bg-surface)]"
                            />
                          </div>

                          <div className="hidden sm:block sm:col-span-2">
                            <Input
                              type="number"
                              step="0.5"
                              min="0"
                              max="10"
                              placeholder="RIR"
                              value={s.rir ?? ""}
                              onChange={(e) =>
                                handleSetInputChange(ex.id, s, "rir", e.target.value)
                              }
                              className="!h-11 text-center font-mono text-sm bg-[var(--bg-surface)]"
                            />
                          </div>

                          <div className="hidden sm:block sm:col-span-2">
                            <button
                              type="button"
                              onClick={() => handleToggleWarmup(ex.id, s)}
                              className={`w-full h-11 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                                s.isWarmup
                                  ? "border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning-fg)]"
                                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                              }`}
                            >
                              {s.isWarmup ? "Warm-up" : "Working"}
                            </button>
                          </div>

                          <div className="sm:col-span-2 flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleComplete(ex, s)}
                              className={`h-10 w-10 sm:h-11 sm:w-12 rounded-lg flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
                                s.completed
                                  ? "bg-[var(--positive)] border-[var(--positive)] text-white"
                                  : "bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-muted)] hover:border-[var(--accent)]"
                              }`}
                              aria-label="Toggle set completed"
                            >
                              <Check className="h-5 w-5" />
                            </button>
                            {ex.sets.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveSet(ex.id, s.id)}
                                className="h-10 w-8 sm:h-11 sm:w-9 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--danger-fg)] cursor-pointer shrink-0"
                                title="Remove set"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Compact mobile row for RIR & Warm-up toggle */}
                        <div className="flex sm:hidden items-center justify-between gap-2 mt-2 pt-2 border-t border-[var(--border-subtle)]/60">
                          <button
                            type="button"
                            onClick={() => handleToggleWarmup(ex.id, s)}
                            className={`px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                              s.isWarmup
                                ? "border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning-fg)]"
                                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                            }`}
                          >
                            {s.isWarmup ? "Warm-up Set" : "Working Set"}
                          </button>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-[var(--text-muted)]">RIR</span>
                            <Input
                              type="number"
                              step="0.5"
                              min="0"
                              max="10"
                              placeholder="—"
                              value={s.rir ?? ""}
                              onChange={(e) =>
                                handleSetInputChange(ex.id, s, "rir", e.target.value)
                              }
                              className="!h-7 !w-14 !px-1.5 text-center font-mono text-xs bg-[var(--bg-surface)]"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" onClick={() => handleAddSet(ex)}>
                        <Plus className="h-3.5 w-3.5" /> Add Set
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => startRestTimer(ex.restSecondsSnapshot ?? 120)}
                      >
                        <Timer className="h-3.5 w-3.5" /> Rest ({ex.restSecondsSnapshot ?? 120}s)
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleSkipExercise(ex)}>
                        {ex.status === "skipped" ? "Unskip" : "Skip"}
                      </Button>
                    </div>

                    <Input
                      placeholder="Exercise notes..."
                      defaultValue={ex.notes}
                      onBlur={(e) => handleExerciseNotesBlur(ex.id, e.target.value)}
                      className="w-full sm:w-64 !py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Card className="p-4 space-y-2">
        <label className="text-xs font-semibold text-[var(--text-secondary)]">
          Session Notes
        </label>
        <textarea
          rows={2}
          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--text-primary)]"
          placeholder="How did energy, bar speed, and recovery feel today?"
          value={sessionNotes}
          onChange={(e) => setSessionNotes(e.target.value)}
        />
      </Card>

      {guideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
          onClick={() => setGuideModal(null)}
        >
          <Card
            className="w-full max-w-md p-5 space-y-3 animate-enter"
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">{guideModal.name}</h3>
              <Button size="sm" variant="ghost" onClick={() => setGuideModal(null)}>
                Close
              </Button>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[#13151a] p-2">
              <img
                src={guideModal.imageUrl}
                alt={guideModal.name}
                className="w-full h-52 object-contain"
              />
            </div>
            {guideModal.instructions && (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                <strong>Form cues:</strong> {guideModal.instructions}
              </p>
            )}
          </Card>
        </div>
      )}

      {summaryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
          <Card className="w-full max-w-lg p-6 space-y-5 border-[var(--positive-border)] animate-enter">
            <div className="text-center space-y-2">
              <div className="h-12 w-12 rounded-xl bg-[var(--positive-soft)] text-[var(--positive-fg)] flex items-center justify-center mx-auto">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight">Workout Complete!</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                {summaryModal.session.sessionName} saved to your immutable training history.
              </p>
            </div>

            <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] py-3 text-center">
              <div>
                <p className="text-lg font-bold tabular-nums">{formatDuration(elapsedSec)}</p>
                <p className="text-[11px] text-[var(--text-muted)]">Duration</p>
              </div>
              <div>
                <p className="text-lg font-bold tabular-nums">
                  {summaryModal.session.totalCompletedSets}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">Sets Done</p>
              </div>
              <div>
                <p className="text-lg font-bold tabular-nums text-[var(--positive-fg)]">
                  {displayWeight(summaryModal.session.totalVolumeKg)}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">Total Volume</p>
              </div>
            </div>

            {summaryModal.newPersonalRecords.length > 0 && (
              <div className="rounded-lg border border-[var(--warning-border)] bg-[var(--warning-soft)] p-4 space-y-2">
                <p className="text-xs font-bold text-[var(--warning-fg)] flex items-center gap-1.5">
                  <Award className="h-4 w-4" />
                  {summaryModal.newPersonalRecords.length} New Personal Record(s)!
                </p>
                <div className="space-y-1.5">
                  {summaryModal.newPersonalRecords.map((pr, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs">
                      <span>
                        <strong>{pr.exerciseName}</strong> ({pr.recordType.replace(/_/g, " ")})
                      </span>
                      <span className="font-mono font-bold text-[var(--warning-fg)]">
                        {pr.recordType === "best_reps_at_weight"
                          ? `${pr.value} reps`
                          : displayWeight(pr.value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-3">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => router.push("/history")}
              >
                View History
              </Button>
              <Button className="flex-1" onClick={() => router.push("/")}>
                Back to Overview
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
