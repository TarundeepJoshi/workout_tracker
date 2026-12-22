"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardList,
  Copy,
  Edit3,
  Layers,
  Plus,
  Trash2,
} from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { Badge, Button, Card, LoadingSpinner } from "@/components/ui/Primitives";

interface PlanSummary {
  id: string;
  name: string;
  description: string;
  goal: string;
  experienceLevel: string;
  scheduleType: string;
  status: string;
  currentVersionNumber: number;
  versionCount: number;
  totalTrainingDays: number;
  totalRestDays: number;
  totalWorkingSets: number;
  days: Array<{
    id: string;
    dayName: string;
    dayType: string;
    exercises: Array<{ id: string; exerciseName: string; plannedSets: number }>;
  }>;
}

export default function PlansPage() {
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadPlans() {
    setLoading(true);
    try {
      const res = await apiFetch<PlanSummary[]>("/api/v1/workout-plans");
      setPlans(res);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlans();
  }, []);

  async function handleActivate(planId: string) {
    setBusyId(planId);
    try {
      await apiFetch(`/api/v1/workout-plans/${planId}/activate`, { method: "POST" });
      await loadPlans();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDuplicate(planId: string) {
    setBusyId(planId);
    try {
      await apiFetch(`/api/v1/workout-plans/${planId}/duplicate`, { method: "POST" });
      await loadPlans();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(planId: string, name: string) {
    if (!confirm(`Delete "${name}"? Completed workout history will still be preserved.`)) return;
    setBusyId(planId);
    try {
      await apiFetch(`/api/v1/workout-plans/${planId}`, { method: "DELETE" });
      await loadPlans();
    } finally {
      setBusyId(null);
    }
  }

  async function handleImportDefault() {
    setBusyId("seed");
    try {
      await apiFetch("/api/v1/workout-plans/seed-default", { method: "POST" });
      await loadPlans();
    } finally {
      setBusyId(null);
    }
  }

  async function handleImportPpl() {
    setBusyId("seed-ppl");
    try {
      await apiFetch("/api/v1/workout-plans/seed-ppl", { method: "POST" });
      await loadPlans();
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <LoadingSpinner label="Loading workout plans" />;

  const statusVariant = (status: string) => {
    if (status === "active") return "green" as const;
    if (status === "paused") return "amber" as const;
    if (status === "completed") return "accent" as const;
    return "neutral" as const;
  };

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Program Management
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5">Workout Plans</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Build, duplicate, and version any training split without altering historical logs.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            className="sm:h-9 sm:px-3.5 sm:text-sm"
            onClick={handleImportPpl}
            disabled={busyId === "seed-ppl"}
          >
            {busyId === "seed-ppl" ? "Adding PPL..." : "+ 6-Day Push/Pull/Legs"}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="sm:h-9 sm:px-3.5 sm:text-sm"
            onClick={handleImportDefault}
            disabled={busyId === "seed"}
          >
            + 4-Day Upper/Lower
          </Button>
          <Link href="/plans/new">
            <Button>
              <Plus className="h-4 w-4" />
              Create New Plan
            </Button>
          </Link>
        </div>
      </div>

      {plans.length === 0 ? (
        <Card className="p-10 text-center space-y-4">
          <ClipboardList className="h-9 w-9 text-[var(--text-muted)] mx-auto" />
          <h2 className="text-base font-bold">No workout plans yet</h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Create a custom program from scratch or load the starter 4-Day Upper/Lower split.
          </p>
          <div className="flex justify-center gap-3">
            <Button variant="secondary" onClick={handleImportDefault}>
              Import Starter Plan
            </Button>
            <Link href="/plans/new">
              <Button>Create Custom Plan</Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {plans.map((plan) => (
            <Card
              key={plan.id}
              className={`flex flex-col justify-between overflow-hidden ${
                plan.status === "active" ? "border-[var(--positive-border)]" : ""
              }`}
            >
              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-2">
                      <Badge variant={statusVariant(plan.status)}>
                        {plan.status === "active" && <CheckCircle2 className="h-3 w-3" />}
                        <span className="capitalize">{plan.status}</span>
                      </Badge>
                      <Badge variant="neutral">
                        <Layers className="h-3 w-3" />v{plan.currentVersionNumber}
                      </Badge>
                      <Badge variant="neutral" className="capitalize">
                        {plan.goal.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <h2 className="text-lg font-bold tracking-tight">{plan.name}</h2>
                  </div>
                </div>

                {plan.description && (
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {plan.description}
                  </p>
                )}

                <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] py-2.5 text-center">
                  <div>
                    <p className="text-base font-bold tabular-nums">{plan.totalTrainingDays}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">Training Days</p>
                  </div>
                  <div>
                    <p className="text-base font-bold tabular-nums">{plan.totalRestDays}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">Rest Days</p>
                  </div>
                  <div>
                    <p className="text-base font-bold tabular-nums">{plan.totalWorkingSets}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">Weekly Sets</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {plan.days.map((d) => (
                    <span
                      key={d.id}
                      className={`text-[11px] px-2.5 py-1 rounded-md border ${
                        d.dayType === "rest"
                          ? "border-[var(--border-subtle)] text-[var(--text-muted)] bg-transparent"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-primary)] font-medium"
                      }`}
                    >
                      {d.dayName}
                    </span>
                  ))}
                </div>
              </div>

              <div className="px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/50 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {plan.status !== "active" && (
                    <Button
                      size="sm"
                      variant="success"
                      disabled={busyId === plan.id}
                      onClick={() => handleActivate(plan.id)}
                    >
                      Activate
                    </Button>
                  )}
                  <Link href={`/plans/${plan.id}`}>
                    <Button size="sm" variant="secondary">
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit (New Version)
                    </Button>
                  </Link>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busyId === plan.id}
                    onClick={() => handleDuplicate(plan.id)}
                    title="Duplicate plan"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-[var(--danger-fg)]"
                    disabled={busyId === plan.id}
                    onClick={() => handleDelete(plan.id, plan.name)}
                    title="Delete plan"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
