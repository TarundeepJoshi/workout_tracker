"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, Plus, Search, Star, Trash2, X } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { Badge, Button, Card, Input, LoadingSpinner, Select } from "@/components/ui/Primitives";

interface MuscleGroupOption {
  id: string;
  name: string;
  slug: string;
}

interface ExerciseItem {
  id: string;
  name: string;
  description: string;
  equipment: string;
  movementPattern: string;
  category: string;
  instructions: string;
  imageUrl: string | null;
  isCustom: boolean;
  isFavorite: boolean;
  primaryMuscle: {
    muscleGroupId: string;
    muscleName: string;
    muscleSlug: string;
    headFocus: string;
  } | null;
  secondaryMuscles: Array<{
    muscleGroupId: string;
    muscleName: string;
    muscleSlug: string;
    headFocus: string;
  }>;
}

export default function ExercisesPage() {
  const [exercises, setExercises] = useState<ExerciseItem[]>([]);
  const [muscles, setMuscles] = useState<MuscleGroupOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [muscleFilter, setMuscleFilter] = useState("");
  const [equipFilter, setEquipFilter] = useState("");
  const [patternFilter, setPatternFilter] = useState("");
  const [favOnly, setFavOnly] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [equipment, setEquipment] = useState("barbell");
  const [movementPattern, setMovementPattern] = useState("compound");
  const [category, setCategory] = useState("strength");
  const [primaryMuscleId, setPrimaryMuscleId] = useState("");
  const [primaryHeadFocus, setPrimaryHeadFocus] = useState("");
  const [instructions, setInstructions] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (muscleFilter) params.set("muscle", muscleFilter);
      if (equipFilter) params.set("equipment", equipFilter);
      if (patternFilter) params.set("movementPattern", patternFilter);
      if (favOnly) params.set("favorites", "true");

      const [exs, mgs] = await Promise.all([
        apiFetch<ExerciseItem[]>(`/api/v1/exercises?${params.toString()}`),
        apiFetch<MuscleGroupOption[]>("/api/v1/muscle-groups"),
      ]);
      setExercises(exs);
      setMuscles(mgs);
      if (!primaryMuscleId && mgs.length > 0) setPrimaryMuscleId(mgs[0].id);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, muscleFilter, equipFilter, patternFilter, favOnly]);

  async function toggleFavorite(ex: ExerciseItem) {
    await apiFetch(`/api/v1/exercises/${ex.id}`, {
      method: "PUT",
      body: JSON.stringify({ isFavorite: !ex.isFavorite }),
    });
    setExercises((prev) =>
      prev.map((item) =>
        item.id === ex.id ? { ...item, isFavorite: !item.isFavorite } : item
      )
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !primaryMuscleId) return;
    setSaving(true);
    try {
      await apiFetch("/api/v1/exercises", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description,
          equipment,
          movementPattern,
          category,
          instructions,
          primaryMuscleGroupId: primaryMuscleId,
          primaryHeadFocus,
        }),
      });
      setName("");
      setDescription("");
      setPrimaryHeadFocus("");
      setInstructions("");
      setShowCreateModal(false);
      await loadAll();
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteCustom(ex: ExerciseItem) {
    if (!confirm(`Delete custom exercise "${ex.name}"? Past workout history remains preserved.`)) {
      return;
    }
    await apiFetch(`/api/v1/exercises/${ex.id}`, { method: "DELETE" });
    await loadAll();
  }

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Movement Database
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5">Exercise Library</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Shared movements across every plan with anatomical focus and per-exercise analytics.
          </p>
        </div>
        <Button onClick={() => setShowCreateModal(true)}>
          <Plus className="h-4 w-4" />
          New Custom Exercise
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-[var(--text-muted)]" />
            <Input
              placeholder="Search exercise or muscle..."
              className="!pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={muscleFilter} onChange={(e) => setMuscleFilter(e.target.value)}>
            <option value="">All Muscle Groups</option>
            {muscles.map((m) => (
              <option key={m.id} value={m.slug}>
                {m.name}
              </option>
            ))}
          </Select>
          <Select value={equipFilter} onChange={(e) => setEquipFilter(e.target.value)}>
            <option value="">All Equipment</option>
            <option value="barbell">Barbell</option>
            <option value="dumbbell">Dumbbell</option>
            <option value="cable">Cable</option>
            <option value="machine">Machine</option>
            <option value="bodyweight">Bodyweight</option>
          </Select>
          <div className="flex gap-2">
            <Select value={patternFilter} onChange={(e) => setPatternFilter(e.target.value)}>
              <option value="">All Patterns</option>
              <option value="horizontal_push">Horizontal Push</option>
              <option value="vertical_push">Vertical Push</option>
              <option value="horizontal_pull">Horizontal Pull</option>
              <option value="vertical_pull">Vertical Pull</option>
              <option value="squat">Squat</option>
              <option value="hinge">Hinge</option>
              <option value="lunge">Lunge</option>
              <option value="isolation">Isolation</option>
              <option value="core">Core</option>
            </Select>
            <button
              type="button"
              onClick={() => setFavOnly(!favOnly)}
              className={`px-3 rounded-lg border cursor-pointer transition-colors ${
                favOnly
                  ? "border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning-fg)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]"
              }`}
              title="Favorites only"
            >
              <Star className={`h-4 w-4 ${favOnly ? "fill-current" : ""}`} />
            </button>
          </div>
        </div>
      </Card>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <Card className="w-full max-w-lg p-6 space-y-4 animate-enter">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Create Custom Exercise</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Exercise Name *
                </label>
                <Input
                  required
                  placeholder="e.g., Smith Machine Incline Press"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Primary Muscle *
                  </label>
                  <Select
                    value={primaryMuscleId}
                    onChange={(e) => setPrimaryMuscleId(e.target.value)}
                  >
                    {muscles.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Muscle-Head Emphasis
                  </label>
                  <Input
                    placeholder="e.g., Clavicular / upper fibres"
                    value={primaryHeadFocus}
                    onChange={(e) => setPrimaryHeadFocus(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Equipment
                  </label>
                  <Select value={equipment} onChange={(e) => setEquipment(e.target.value)}>
                    <option value="barbell">Barbell</option>
                    <option value="dumbbell">Dumbbell</option>
                    <option value="cable">Cable</option>
                    <option value="machine">Machine</option>
                    <option value="bodyweight">Bodyweight</option>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Pattern
                  </label>
                  <Select
                    value={movementPattern}
                    onChange={(e) => setMovementPattern(e.target.value)}
                  >
                    <option value="compound">Compound</option>
                    <option value="horizontal_push">Horizontal Push</option>
                    <option value="vertical_push">Vertical Push</option>
                    <option value="horizontal_pull">Horizontal Pull</option>
                    <option value="vertical_pull">Vertical Pull</option>
                    <option value="squat">Squat</option>
                    <option value="hinge">Hinge</option>
                    <option value="isolation">Isolation</option>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Category
                  </label>
                  <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="strength">Strength</option>
                    <option value="hypertrophy">Hypertrophy</option>
                    <option value="mobility">Mobility</option>
                  </Select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Description &amp; Cues
                </label>
                <Input
                  placeholder="Brief exercise summary..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Execution Instructions
                </label>
                <textarea
                  rows={2}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  placeholder="Setup and execution form cues..."
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Exercise"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading exercise library" />
      ) : exercises.length === 0 ? (
        <Card className="p-10 text-center text-sm text-[var(--text-secondary)]">
          No exercises match your current filters.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {exercises.map((ex) => (
            <Card
              key={ex.id}
              className="flex flex-col justify-between overflow-hidden hover:border-[var(--border-strong)] transition-colors"
            >
              {ex.imageUrl && (
                <Link
                  href={`/exercises/${ex.id}`}
                  className="block border-b border-[var(--border-subtle)] bg-[#13151a] overflow-hidden"
                >
                  <img
                    src={ex.imageUrl}
                    alt={`${ex.name} exercise guide and target muscle`}
                    className="w-full h-36 sm:h-40 object-contain p-2"
                    loading="lazy"
                  />
                </Link>
              )}
              <div className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-sm md:text-base">{ex.name}</h3>
                      {ex.isCustom && <Badge variant="accent">Custom</Badge>}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] capitalize mt-0.5">
                      {ex.equipment} · {ex.movementPattern.replace(/_/g, " ")} · {ex.category}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(ex)}
                    className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                      ex.isFavorite
                        ? "text-[var(--warning-fg)]"
                        : "text-[var(--text-muted)] hover:text-[var(--warning-fg)]"
                    }`}
                    title="Toggle favorite"
                  >
                    <Star className={`h-4 w-4 ${ex.isFavorite ? "fill-current" : ""}`} />
                  </button>
                </div>

                {ex.description && (
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                    {ex.description}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {ex.primaryMuscle && (
                    <Badge variant="green">
                      {ex.primaryMuscle.muscleName}
                      {ex.primaryMuscle.headFocus ? ` · ${ex.primaryMuscle.headFocus}` : ""}
                    </Badge>
                  )}
                  {ex.secondaryMuscles.map((sm) => (
                    <Badge key={sm.muscleSlug} variant="neutral">
                      {sm.muscleName}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/50 flex items-center justify-between">
                <Link href={`/exercises/${ex.id}`}>
                  <Button size="sm" variant="ghost">
                    <BarChart3 className="h-3.5 w-3.5 text-[var(--accent-fg)]" />
                    Progression
                  </Button>
                </Link>
                {ex.isCustom ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-[var(--danger-fg)]"
                    onClick={() => handleDeleteCustom(ex)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                ) : (
                  <span className="text-[11px] text-[var(--text-muted)]">Core Library</span>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
