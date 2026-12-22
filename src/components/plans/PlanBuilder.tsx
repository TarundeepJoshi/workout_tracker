"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Dumbbell,
  History,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { useApp } from "@/components/providers/AppContext";
import { Badge, Button, Card, Input, Select } from "@/components/ui/Primitives";
import { format } from "date-fns";

export interface LibraryExercise {
  id: string;
  name: string;
  equipment: string;
  movementPattern: string;
  category: string;
  imageUrl?: string | null;
  primaryMuscle: { muscleName: string; muscleSlug: string; headFocus: string } | null;
}

export interface MuscleGroupOption {
  id: string;
  name: string;
  slug: string;
}

export interface BuilderSet {
  setOrder: number;
  targetReps: number;
  targetWeight: number | null;
  targetRir: number | null;
  isWarmup: boolean;
  setType: "working" | "warmup" | "drop" | "superset" | "failure";
}

export interface BuilderExercise {
  localId: string;
  exerciseId: string;
  exerciseName: string;
  primaryMuscleName?: string;
  equipment?: string;
  plannedSets: number;
  minReps: number;
  maxReps: number;
  targetWeight: number | null;
  restSeconds: number;
  tempo: string;
  notes: string;
  showAdvanced: boolean;
  customSets: BuilderSet[];
}

export interface BuilderDay {
  localId: string;
  dayName: string;
  dayType: "training" | "rest";
  description: string;
  estimatedMinutes: number | null;
  exercises: BuilderExercise[];
}

export interface PlanVersionInfo {
  id: string;
  versionNumber: number;
  name: string;
  changeSummary: string;
  createdAt: string;
}

export interface PlanBuilderInitialData {
  id?: string;
  name: string;
  description: string;
  goal: string;
  experienceLevel: string;
  scheduleType: "weekly" | "sequential" | "custom";
  status: "draft" | "active" | "paused" | "completed" | "archived";
  startDate: string | null;
  endDate: string | null;
  days: BuilderDay[];
  versions?: PlanVersionInfo[];
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

const GOALS = [
  { value: "hypertrophy", label: "Muscle Hypertrophy" },
  { value: "max_strength", label: "Maximum Strength" },
  { value: "strength_and_size", label: "Strength and Size" },
  { value: "general_fitness", label: "General Fitness" },
  { value: "endurance", label: "Endurance" },
  { value: "fat_loss", label: "Fat Loss" },
  { value: "custom", label: "Custom" },
];

export function PlanBuilder({ initial }: { initial?: PlanBuilderInitialData }) {
  const router = useRouter();
  const { unit, convertWeightValue, inputToKg } = useApp();
  const isEditing = Boolean(initial?.id);

  const [step, setStep] = useState<number>(1);
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [goal, setGoal] = useState(initial?.goal ?? "strength_and_size");
  const [experienceLevel, setExperienceLevel] = useState(
    initial?.experienceLevel ?? "intermediate"
  );
  const [scheduleType, setScheduleType] = useState<"weekly" | "sequential" | "custom">(
    initial?.scheduleType ?? "weekly"
  );
  const [status, setStatus] = useState<
    "draft" | "active" | "paused" | "completed" | "archived"
  >(initial?.status ?? "draft");
  const [startDate, setStartDate] = useState(initial?.startDate ?? "");
  const [endDate, setEndDate] = useState(initial?.endDate ?? "");
  const [changeSummary, setChangeSummary] = useState("");

  const [days, setDays] = useState<BuilderDay[]>(
    initial?.days && initial.days.length > 0
      ? initial.days
      : [
          {
            localId: uid(),
            dayName: "Day 1 — Upper A",
            dayType: "training",
            description: "",
            estimatedMinutes: 60,
            exercises: [],
          },
          {
            localId: uid(),
            dayName: "Day 2 — Lower A",
            dayType: "training",
            description: "",
            estimatedMinutes: 60,
            exercises: [],
          },
          {
            localId: uid(),
            dayName: "Day 3 — Rest",
            dayType: "rest",
            description: "Active recovery",
            estimatedMinutes: 0,
            exercises: [],
          },
        ]
  );

  const [activeDayIdx, setActiveDayIdx] = useState(0);
  const [library, setLibrary] = useState<LibraryExercise[]>([]);
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroupOption[]>([]);
  const [exSearch, setExSearch] = useState("");
  const [exMuscleFilter, setExMuscleFilter] = useState("");

  // Quick custom exercise modal
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customEquip, setCustomEquip] = useState("barbell");
  const [customMuscleId, setCustomMuscleId] = useState("");

  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<LibraryExercise[]>("/api/v1/exercises"),
      apiFetch<MuscleGroupOption[]>("/api/v1/muscle-groups"),
    ]).then(([exs, mgs]) => {
      setLibrary(exs);
      setMuscleGroups(mgs);
      if (mgs.length > 0) setCustomMuscleId(mgs[0].id);
    });
  }, []);

  const filteredLibrary = useMemo(() => {
    return library.filter((e) => {
      if (exSearch && !e.name.toLowerCase().includes(exSearch.toLowerCase())) return false;
      if (exMuscleFilter && e.primaryMuscle?.muscleSlug !== exMuscleFilter) return false;
      return true;
    });
  }, [library, exSearch, exMuscleFilter]);

  const activeDay = days[activeDayIdx] ?? days[0];

  function addDay(dayType: "training" | "rest" = "training") {
    const nextNum = days.length + 1;
    setDays((prev) => [
      ...prev,
      {
        localId: uid(),
        dayName: dayType === "rest" ? `Day ${nextNum} — Rest` : `Day ${nextNum} — Training`,
        dayType,
        description: "",
        estimatedMinutes: dayType === "rest" ? 0 : 60,
        exercises: [],
      },
    ]);
    setActiveDayIdx(days.length);
  }

  function moveDay(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= days.length) return;
    setDays((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
    setActiveDayIdx(target);
  }

  function duplicateDay(idx: number) {
    const src = days[idx];
    const clone: BuilderDay = {
      ...src,
      localId: uid(),
      dayName: `${src.dayName} (Copy)`,
      exercises: src.exercises.map((e) => ({
        ...e,
        localId: uid(),
        customSets: e.customSets.map((cs) => ({ ...cs })),
      })),
    };
    setDays((prev) => [...prev.slice(0, idx + 1), clone, ...prev.slice(idx + 1)]);
  }

  function removeDay(idx: number) {
    if (days.length <= 1) return;
    setDays((prev) => prev.filter((_, i) => i !== idx));
    setActiveDayIdx((prev) => Math.max(0, Math.min(prev, days.length - 2)));
  }

  function updateDayField(idx: number, patch: Partial<BuilderDay>) {
    setDays((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  }

  function addExerciseToActiveDay(ex: LibraryExercise) {
    if (!activeDay || activeDay.dayType === "rest") return;
    const newEx: BuilderExercise = {
      localId: uid(),
      exerciseId: ex.id,
      exerciseName: ex.name,
      primaryMuscleName: ex.primaryMuscle?.muscleName,
      equipment: ex.equipment,
      plannedSets: 3,
      minReps: 8,
      maxReps: 12,
      targetWeight: null,
      restSeconds: 120,
      tempo: "",
      notes: "",
      showAdvanced: false,
      customSets: [],
    };
    updateDayField(activeDayIdx, {
      exercises: [...activeDay.exercises, newEx],
    });
  }

  function updateExercise(dayIdx: number, exIdx: number, patch: Partial<BuilderExercise>) {
    setDays((prev) =>
      prev.map((d, di) =>
        di !== dayIdx
          ? d
          : {
              ...d,
              exercises: d.exercises.map((ex, ei) => (ei === exIdx ? { ...ex, ...patch } : ex)),
            }
      )
    );
  }

  function moveExercise(dayIdx: number, exIdx: number, dir: -1 | 1) {
    const day = days[dayIdx];
    const target = exIdx + dir;
    if (!day || target < 0 || target >= day.exercises.length) return;
    const next = [...day.exercises];
    const [item] = next.splice(exIdx, 1);
    next.splice(target, 0, item);
    updateDayField(dayIdx, { exercises: next });
  }

  function duplicateExercise(dayIdx: number, exIdx: number) {
    const day = days[dayIdx];
    if (!day) return;
    const src = day.exercises[exIdx];
    const clone: BuilderExercise = {
      ...src,
      localId: uid(),
      customSets: src.customSets.map((cs) => ({ ...cs })),
    };
    updateDayField(dayIdx, {
      exercises: [
        ...day.exercises.slice(0, exIdx + 1),
        clone,
        ...day.exercises.slice(exIdx + 1),
      ],
    });
  }

  function removeExercise(dayIdx: number, exIdx: number) {
    const day = days[dayIdx];
    if (!day) return;
    updateDayField(dayIdx, {
      exercises: day.exercises.filter((_, i) => i !== exIdx),
    });
  }

  function toggleAdvancedSets(dayIdx: number, exIdx: number) {
    const ex = days[dayIdx]?.exercises[exIdx];
    if (!ex) return;
    const nextShow = !ex.showAdvanced;
    let customSets = ex.customSets;
    if (nextShow && customSets.length === 0) {
      customSets = Array.from({ length: ex.plannedSets }, (_, i) => ({
        setOrder: i + 1,
        targetReps: ex.minReps,
        targetWeight: ex.targetWeight,
        targetRir: 2,
        isWarmup: false,
        setType: "working",
      }));
    }
    updateExercise(dayIdx, exIdx, { showAdvanced: nextShow, customSets });
  }

  async function handleCreateCustomExercise(e: React.FormEvent) {
    e.preventDefault();
    if (!customName.trim() || !customMuscleId) return;
    const created = await apiFetch<LibraryExercise>("/api/v1/exercises", {
      method: "POST",
      body: JSON.stringify({
        name: customName.trim(),
        equipment: customEquip,
        movementPattern: "compound",
        category: "strength",
        primaryMuscleGroupId: customMuscleId,
      }),
    });
    setLibrary((prev) => [created, ...prev]);
    addExerciseToActiveDay(created);
    setCustomName("");
    setShowCustomModal(false);
  }

  // Review statistics
  const reviewStats = useMemo(() => {
    const trainingDays = days.filter((d) => d.dayType === "training");
    const totalSets = trainingDays.reduce(
      (sum, d) => sum + d.exercises.reduce((s, e) => s + e.plannedSets, 0),
      0
    );
    const muscleCoverage = new Map<string, number>();
    for (const d of trainingDays) {
      for (const e of d.exercises) {
        const lib = library.find((l) => l.id === e.exerciseId);
        const mName = e.primaryMuscleName ?? lib?.primaryMuscle?.muscleName ?? "Other";
        muscleCoverage.set(mName, (muscleCoverage.get(mName) ?? 0) + e.plannedSets);
      }
    }
    return {
      trainingDaysCount: trainingDays.length,
      restDaysCount: days.length - trainingDays.length,
      totalExercises: trainingDays.reduce((sum, d) => sum + d.exercises.length, 0),
      totalSets,
      muscleCoverage: Array.from(muscleCoverage.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [days, library]);

  async function savePlan(overrideStatus?: "draft" | "active") {
    if (!name.trim()) {
      setError("Please enter a workout plan name.");
      setStep(1);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        description,
        goal,
        experienceLevel,
        scheduleType,
        status: overrideStatus ?? status,
        startDate: startDate || null,
        endDate: endDate || null,
        changeSummary:
          changeSummary.trim() ||
          (isEditing ? "Updated workout plan structure" : "Initial plan creation"),
        days: days.map((d, dIdx) => ({
          dayName: d.dayName.trim() || `Day ${dIdx + 1}`,
          sequenceOrder: dIdx + 1,
          dayType: d.dayType,
          description: d.description,
          estimatedMinutes: d.estimatedMinutes ?? null,
          exercises:
            d.dayType === "rest"
              ? []
              : d.exercises.map((e, eIdx) => ({
                  exerciseId: e.exerciseId,
                  sequenceOrder: eIdx + 1,
                  plannedSets: e.plannedSets,
                  minReps: e.minReps,
                  maxReps: Math.max(e.minReps, e.maxReps),
                  targetWeight: e.targetWeight,
                  restSeconds: e.restSeconds,
                  tempo: e.tempo,
                  notes: e.notes,
                  customSets:
                    e.showAdvanced && e.customSets.length > 0 ? e.customSets : undefined,
                })),
        })),
      };

      if (isEditing && initial?.id) {
        await apiFetch(`/api/v1/workout-plans/${initial.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/v1/workout-plans", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      router.push("/plans");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save plan");
    } finally {
      setSaving(false);
    }
  }

  const STEPS = [
    { num: 1, title: "Plan Info" },
    { num: 2, title: "Training Days" },
    { num: 3, title: "Exercises & Sets" },
    { num: 4, title: "Review & Save" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isEditing ? `Edit Plan — ${initial?.name}` : "Create Workout Plan"}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {isEditing
              ? "Saving creates a new plan version so completed workout history remains intact."
              : "Design any training split with custom days, exercises, rep ranges, and set prescriptions."}
          </p>
        </div>
        {isEditing && initial?.versions && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowVersionHistory(!showVersionHistory)}
          >
            <History className="h-4 w-4" />
            Version History ({initial.versions.length})
          </Button>
        )}
      </div>

      {/* Version History Drawer */}
      {showVersionHistory && initial?.versions && (
        <Card className="p-4 border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-2.5 animate-enter">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <History className="h-4 w-4 text-[var(--accent-fg)]" />
              Plan Version History
            </h3>
            <button
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              onClick={() => setShowVersionHistory(false)}
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {initial.versions.map((v) => (
              <div
                key={v.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs"
              >
                <div className="flex items-center justify-between font-semibold">
                  <span>Version {v.versionNumber}</span>
                  <span className="text-[var(--text-muted)]">
                    {format(new Date(v.createdAt), "MMM d, yyyy HH:mm")}
                  </span>
                </div>
                <p className="text-[var(--text-secondary)] mt-1">{v.changeSummary}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {STEPS.map((s) => (
          <button
            key={s.num}
            type="button"
            onClick={() => setStep(s.num)}
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
              step === s.num
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-fg)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <span
              className={`h-6 w-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                step === s.num
                  ? "bg-[var(--accent)] text-white"
                  : "bg-[var(--bg-surface-2)] text-[var(--text-muted)]"
              }`}
            >
              {s.num}
            </span>
            <span className="text-xs sm:text-sm font-semibold">{s.title}</span>
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--danger-border)] bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger-fg)]">
          {error}
        </div>
      )}

      {/* STEP 1: Plan Metadata */}
      {step === 1 && (
        <Card className="p-5 md:p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Plan Name *
              </label>
              <Input
                placeholder="e.g., 5-Day Push Pull Legs / Upper Lower"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Description
              </label>
              <textarea
                rows={3}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-blue-500 focus:outline-none"
                placeholder="Training focus, progression model, or weekly notes..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Training Goal
              </label>
              <Select value={goal} onChange={(e) => setGoal(e.target.value)}>
                {GOALS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Experience Level
              </label>
              <Select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Schedule Structure
              </label>
              <Select
                value={scheduleType}
                onChange={(e) =>
                  setScheduleType(e.target.value as "weekly" | "sequential" | "custom")
                }
              >
                <option value="weekly">Weekly Calendar Schedule</option>
                <option value="sequential">Sequential Rotation (Day 1..N)</option>
                <option value="custom">Custom Split</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Plan Status
              </label>
              <Select
                value={status}
                onChange={(e) =>
                  setStatus(
                    e.target.value as "draft" | "active" | "paused" | "completed" | "archived"
                  )
                }
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Start Date (optional)
              </label>
              <Input
                type="date"
                value={startDate ?? ""}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                End Date (optional)
              </label>
              <Input
                type="date"
                value={endDate ?? ""}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>

            {isEditing && (
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Version Change Summary
                </label>
                <Input
                  placeholder="e.g., Increased Bench Press from 4 to 5 sets"
                  value={changeSummary}
                  onChange={(e) => setChangeSummary(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <Button onClick={() => setStep(2)}>
              Next: Training Days <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 2: Training Days */}
      {step === 2 && (
        <Card className="p-5 md:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">Configure Training & Rest Days</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Add unlimited days, rename, reorder, duplicate, or mark days as Rest.
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => addDay("training")}>
                <Plus className="h-4 w-4" /> Add Training Day
              </Button>
              <Button size="sm" variant="secondary" onClick={() => addDay("rest")}>
                <Plus className="h-4 w-4" /> Add Rest Day
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            {days.map((d, idx) => (
              <div
                key={d.localId}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-4 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-center gap-3">
                  <span className="text-xs font-mono text-[var(--text-muted)] w-12 shrink-0">
                    Day {idx + 1}
                  </span>
                  <Input
                    value={d.dayName}
                    onChange={(e) => updateDayField(idx, { dayName: e.target.value })}
                    placeholder="Day name (e.g., Push A)"
                    className="flex-1"
                  />
                  <Select
                    value={d.dayType}
                    onChange={(e) =>
                      updateDayField(idx, {
                        dayType: e.target.value as "training" | "rest",
                      })
                    }
                    className="md:w-36"
                  >
                    <option value="training">Training Day</option>
                    <option value="rest">Rest Day</option>
                  </Select>
                  {d.dayType === "training" && (
                    <Input
                      type="number"
                      min={0}
                      max={300}
                      placeholder="Est. min"
                      value={d.estimatedMinutes ?? ""}
                      onChange={(e) =>
                        updateDayField(idx, {
                          estimatedMinutes: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="md:w-28"
                    />
                  )}
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => moveDay(idx, -1)}
                      disabled={idx === 0}
                      title="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => moveDay(idx, 1)}
                      disabled={idx === days.length - 1}
                      title="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => duplicateDay(idx)}
                      title="Duplicate day"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => removeDay(idx)}
                      disabled={days.length <= 1}
                      className="text-red-400"
                      title="Remove day"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <Input
                  value={d.description}
                  onChange={(e) => updateDayField(idx, { description: e.target.value })}
                  placeholder="Optional day instructions or focus notes..."
                  className="text-xs"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-between">
            <Button variant="secondary" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button onClick={() => setStep(3)}>
              Next: Exercises & Sets <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 3: Exercises & Individual Set Targets */}
      {step === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
          {/* Left: Day selector + Configured Exercises */}
          <div className="lg:col-span-7 min-w-0 space-y-4">
            <div className="flex flex-wrap gap-2">
              {days.map((d, idx) => (
                  <button
                    key={d.localId}
                    type="button"
                    onClick={() => setActiveDayIdx(idx)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      idx === activeDayIdx
                        ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                        : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                  {d.dayName} ({d.dayType === "rest" ? "Rest" : `${d.exercises.length} ex`})
                </button>
              ))}
            </div>

            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">{activeDay?.dayName}</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {activeDay?.dayType === "rest"
                      ? "Marked as a rest/recovery day."
                      : "Configure sets, rep ranges, rest, and optional individual set prescriptions."}
                  </p>
                </div>
                <Badge variant={activeDay?.dayType === "rest" ? "neutral" : "blue"}>
                  {activeDay?.dayType === "rest"
                    ? "Rest Day"
                    : `${activeDay?.exercises.reduce((s, e) => s + e.plannedSets, 0) ?? 0} total sets`}
                </Badge>
              </div>

              {activeDay?.dayType === "training" && (
                <div className="space-y-3">
                  {activeDay.exercises.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-8 text-center text-sm text-[var(--text-muted)]">
                      Select exercises from the library panel on the right to add them to{" "}
                      <strong>{activeDay.dayName}</strong>.
                    </div>
                  ) : (
                    activeDay.exercises.map((ex, exIdx) => (
                      <div
                        key={ex.localId}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-4 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="text-xs font-mono text-[var(--text-muted)]">
                              #{exIdx + 1}
                            </span>
                            <span className="font-semibold text-sm">
                              {ex.exerciseName}
                            </span>
                            {ex.primaryMuscleName && (
                              <Badge variant="neutral">{ex.primaryMuscleName}</Badge>
                            )}
                          </div>
                          <div className="flex items-center justify-end gap-1 shrink-0">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => moveExercise(activeDayIdx, exIdx, -1)}
                              disabled={exIdx === 0}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => moveExercise(activeDayIdx, exIdx, 1)}
                              disabled={exIdx === activeDay.exercises.length - 1}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => duplicateExercise(activeDayIdx, exIdx)}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-red-400"
                              onClick={() => removeExercise(activeDayIdx, exIdx)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                          <div>
                            <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                              Sets
                            </label>
                            <Input
                              type="number"
                              min={1}
                              max={20}
                              value={ex.plannedSets}
                              onChange={(e) =>
                                updateExercise(activeDayIdx, exIdx, {
                                  plannedSets: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                              Min Reps
                            </label>
                            <Input
                              type="number"
                              min={1}
                              max={100}
                              value={ex.minReps}
                              onChange={(e) =>
                                updateExercise(activeDayIdx, exIdx, {
                                  minReps: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                              Max Reps
                            </label>
                            <Input
                              type="number"
                              min={1}
                              max={100}
                              value={ex.maxReps}
                              onChange={(e) =>
                                updateExercise(activeDayIdx, exIdx, {
                                  maxReps: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                              Target ({unit})
                            </label>
                            <Input
                              type="number"
                              step="0.5"
                              placeholder="Optional"
                              value={
                                ex.targetWeight !== null
                                  ? convertWeightValue(ex.targetWeight) ?? ""
                                  : ""
                              }
                              onChange={(e) =>
                                updateExercise(activeDayIdx, exIdx, {
                                  targetWeight: e.target.value
                                    ? inputToKg(Number(e.target.value))
                                    : null,
                                })
                              }
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                              Rest (sec)
                            </label>
                            <Input
                              type="number"
                              step={15}
                              min={0}
                              value={ex.restSeconds}
                              onChange={(e) =>
                                updateExercise(activeDayIdx, exIdx, {
                                  restSeconds: Number(e.target.value) || 0,
                                })
                              }
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => toggleAdvancedSets(activeDayIdx, exIdx)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-fg)] hover:underline cursor-pointer"
                          >
                            {ex.showAdvanced ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                            Per-set target prescription (optional)
                          </button>
                          <Input
                            placeholder="Tempo / notes (e.g., 3-1-1-0)"
                            value={ex.notes}
                            onChange={(e) =>
                              updateExercise(activeDayIdx, exIdx, { notes: e.target.value })
                            }
                            className="w-full sm:w-56 !py-1.5 text-xs"
                          />
                        </div>

                        {ex.showAdvanced && (
                          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2.5 overflow-x-auto">
                            <div className="hidden sm:grid sm:grid-cols-5 gap-2 text-[11px] font-semibold text-[var(--text-muted)]">
                              <span>Set</span>
                              <span>Reps</span>
                              <span>Weight ({unit})</span>
                              <span>RIR</span>
                              <span>Type</span>
                            </div>
                            {ex.customSets.map((cs, csIdx) => (
                              <div key={csIdx} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center pb-2 sm:pb-0 border-b sm:border-b-0 border-[var(--border-subtle)] last:border-b-0">
                                <span className="text-xs font-mono col-span-2 sm:col-span-1 font-semibold">Set #{cs.setOrder}</span>
                                <Input
                                  type="number"
                                  className="!py-1 text-xs"
                                  value={cs.targetReps}
                                  onChange={(e) => {
                                    const next = [...ex.customSets];
                                    next[csIdx] = {
                                      ...cs,
                                      targetReps: Number(e.target.value) || 1,
                                    };
                                    updateExercise(activeDayIdx, exIdx, { customSets: next });
                                  }}
                                />
                                <Input
                                  type="number"
                                  step="0.5"
                                  className="!py-1 text-xs"
                                  placeholder="—"
                                  value={
                                    cs.targetWeight !== null
                                      ? convertWeightValue(cs.targetWeight) ?? ""
                                      : ""
                                  }
                                  onChange={(e) => {
                                    const next = [...ex.customSets];
                                    next[csIdx] = {
                                      ...cs,
                                      targetWeight: e.target.value
                                        ? inputToKg(Number(e.target.value))
                                        : null,
                                    };
                                    updateExercise(activeDayIdx, exIdx, { customSets: next });
                                  }}
                                />
                                <Input
                                  type="number"
                                  step="0.5"
                                  className="!py-1 text-xs"
                                  value={cs.targetRir ?? ""}
                                  onChange={(e) => {
                                    const next = [...ex.customSets];
                                    next[csIdx] = {
                                      ...cs,
                                      targetRir: e.target.value ? Number(e.target.value) : null,
                                    };
                                    updateExercise(activeDayIdx, exIdx, { customSets: next });
                                  }}
                                />
                                <Select
                                  className="!py-1 text-xs"
                                  value={cs.setType}
                                  onChange={(e) => {
                                    const st = e.target.value as BuilderSet["setType"];
                                    const next = [...ex.customSets];
                                    next[csIdx] = {
                                      ...cs,
                                      setType: st,
                                      isWarmup: st === "warmup",
                                    };
                                    updateExercise(activeDayIdx, exIdx, { customSets: next });
                                  }}
                                >
                                  <option value="working">Working</option>
                                  <option value="warmup">Warm-up</option>
                                  <option value="drop">Drop</option>
                                  <option value="superset">Superset</option>
                                  <option value="failure">Failure</option>
                                </Select>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              <div className="flex justify-between pt-3 border-t border-[var(--border-subtle)]">
                <Button variant="secondary" onClick={() => setStep(2)}>
                  Back
                </Button>
                <Button onClick={() => setStep(4)}>
                  Next: Review & Save <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          </div>

          {/* Right: Exercise Library Picker */}
          <Card className="lg:col-span-5 min-w-0 p-4 sm:p-5 space-y-3 h-fit lg:sticky lg:top-20">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Dumbbell className="h-4 w-4 text-blue-400" />
                Exercise Library
              </h3>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setShowCustomModal(!showCustomModal)}
              >
                <Plus className="h-3.5 w-3.5" /> Custom Exercise
              </Button>
            </div>

            {showCustomModal && (
              <form
                onSubmit={handleCreateCustomExercise}
                className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-3 space-y-2.5"
              >
                <p className="text-xs font-semibold text-blue-400">Quick Create Custom Exercise</p>
                <Input
                  placeholder="Exercise name"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Select value={customMuscleId} onChange={(e) => setCustomMuscleId(e.target.value)}>
                    {muscleGroups.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </Select>
                  <Select value={customEquip} onChange={(e) => setCustomEquip(e.target.value)}>
                    <option value="barbell">Barbell</option>
                    <option value="dumbbell">Dumbbell</option>
                    <option value="cable">Cable</option>
                    <option value="machine">Machine</option>
                    <option value="bodyweight">Bodyweight</option>
                  </Select>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowCustomModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm">
                    Create & Add
                  </Button>
                </div>
              </form>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="h-4 w-4 absolute left-3 top-2.5 text-[var(--text-muted)]" />
                <Input
                  placeholder="Search exercises..."
                  className="!pl-9"
                  value={exSearch}
                  onChange={(e) => setExSearch(e.target.value)}
                />
              </div>
              <Select
                className="w-full sm:w-36"
                value={exMuscleFilter}
                onChange={(e) => setExMuscleFilter(e.target.value)}
              >
                <option value="">All Muscles</option>
                {muscleGroups.map((m) => (
                  <option key={m.id} value={m.slug}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="max-h-[460px] overflow-y-auto space-y-1.5 pr-1">
              {filteredLibrary.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 hover:border-blue-500/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {ex.imageUrl && (
                      <img
                        src={ex.imageUrl}
                        alt={ex.name}
                        className="w-12 h-8 rounded object-contain bg-[#13151a] border border-[var(--border-subtle)] shrink-0"
                        loading="lazy"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{ex.name}</p>
                      <p className="text-[11px] text-[var(--text-muted)] capitalize truncate">
                        {ex.primaryMuscle?.muscleName ?? "General"} • {ex.equipment}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="shrink-0"
                    disabled={activeDay?.dayType === "rest"}
                    onClick={() => addExerciseToActiveDay(ex)}
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* STEP 4: Review & Save */}
      {step === 4 && (
        <Card className="p-5 md:p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold">{name || "Untitled Plan"}</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {description || "Review your weekly structure, working sets, and muscle coverage."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="blue">{reviewStats.trainingDaysCount} Training Days</Badge>
              <Badge variant="neutral">{reviewStats.restDaysCount} Rest Days</Badge>
              <Badge variant="green">{reviewStats.totalSets} Weekly Working Sets</Badge>
            </div>
          </div>

          {/* Muscle Coverage Breakdown */}
          {reviewStats.muscleCoverage.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
                Prescribed Primary Muscle Coverage (Sets / Cycle)
              </h3>
              <div className="flex flex-wrap gap-2">
                {reviewStats.muscleCoverage.map(([muscle, sets]) => (
                  <div
                    key={muscle}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs flex items-center gap-2"
                  >
                    <span className="font-medium">{muscle}</span>
                    <span className="font-mono font-bold text-blue-400">{sets} sets</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Day-by-Day Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {days.map((d) => (
              <div
                key={d.localId}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{d.dayName}</span>
                  <Badge variant={d.dayType === "rest" ? "neutral" : "blue"}>
                    {d.dayType === "rest" ? "Rest" : `${d.exercises.length} exercises`}
                  </Badge>
                </div>
                {d.dayType === "training" ? (
                  <div className="space-y-1.5">
                    {d.exercises.map((e, i) => (
                      <div
                        key={e.localId}
                        className="flex items-center justify-between text-xs text-[var(--text-secondary)]"
                      >
                        <span>
                          {i + 1}. {e.exerciseName}
                        </span>
                        <span className="font-mono">
                          {e.plannedSets} ×{" "}
                          {e.minReps === e.maxReps ? e.minReps : `${e.minReps}–${e.maxReps}`}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    {d.description || "Rest and recovery day."}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
            <Button variant="secondary" onClick={() => setStep(3)}>
              Back
            </Button>
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => savePlan("draft")}
              >
                <Check className="h-4 w-4" />
                Save as Draft
              </Button>
              <Button disabled={saving} onClick={() => savePlan("active")}>
                <Check className="h-4 w-4" />
                {saving ? "Saving..." : isEditing ? "Save New Version & Activate" : "Save & Activate Plan"}
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
