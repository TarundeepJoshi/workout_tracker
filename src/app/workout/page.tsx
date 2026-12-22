"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, Clock, Play } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { Badge, Button, Card, LoadingSpinner, Select } from "@/components/ui/Primitives";
import { formatDistanceToNow } from "date-fns";

interface PlanItem {
  id: string;
  name: string;
  status: string;
  currentVersionNumber: number;
  days: Array<{
    id: string;
    dayName: string;
    dayType: string;
    description: string;
    estimatedMinutes: number | null;
    exercises: Array<{
      id: string;
      exerciseName: string;
      imageUrl?: string | null;
      plannedSets: number;
      minReps: number;
      maxReps: number;
    }>;
  }>;
}

interface ActiveSession {
  id: string;
  sessionName: string;
  startedAt: string;
  totalCompletedSets: number;
}

export default function StartWorkoutPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [loading, setLoading] = useState(true);
  const [startingDayId, setStartingDayId] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<PlanItem[]>("/api/v1/workout-plans"),
      apiFetch<ActiveSession | null>("/api/v1/workout-sessions/active"),
    ])
      .then(([planList, active]) => {
        setPlans(planList);
        setActiveSession(active);
        const activePlan = planList.find((p) => p.status === "active") ?? planList[0];
        if (activePlan) setSelectedPlanId(activePlan.id);
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleStartDay(dayId: string, dayName: string) {
    if (!selectedPlanId) return;
    setStartingDayId(dayId);
    try {
      const clientKey = `start-${selectedPlanId}-${dayId}-${Math.floor(Date.now() / 5000)}`;
      const session = await apiFetch<{ id: string }>("/api/v1/workout-sessions/start", {
        method: "POST",
        body: JSON.stringify({
          planId: selectedPlanId,
          planDayId: dayId,
          sessionName: dayName,
          clientKey,
        }),
      });
      router.push(`/workout/${session.id}`);
    } finally {
      setStartingDayId(null);
    }
  }

  if (loading) return <LoadingSpinner label="Loading workout selector" />;

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? plans[0] ?? null;
  const trainingDays = selectedPlan?.days.filter((d) => d.dayType === "training") ?? [];

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Workout Execution
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5">Start Workout</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Each session takes a clean snapshot of your selected plan without overwriting past workouts.
          </p>
        </div>

        {plans.length > 0 && (
          <div className="w-full sm:w-72">
            <Select
              value={selectedPlanId}
              onChange={(e) => setSelectedPlanId(e.target.value)}
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.status})
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {activeSession && (
        <Card className="p-5 border-[var(--positive-border)] bg-[var(--positive-soft)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="green">In Progress · Autosaved</Badge>
              <span className="text-xs text-[var(--text-secondary)]">
                Started {formatDistanceToNow(new Date(activeSession.startedAt), { addSuffix: true })}
              </span>
            </div>
            <h2 className="text-lg font-bold">{activeSession.sessionName}</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {activeSession.totalCompletedSets} working sets logged so far.
            </p>
          </div>
          <Link href={`/workout/${activeSession.id}`}>
            <Button variant="success" size="lg">
              <Play className="h-4 w-4 fill-current" />
              Resume Session
            </Button>
          </Link>
        </Card>
      )}

      {!selectedPlan ? (
        <Card className="p-10 text-center space-y-4">
          <Calendar className="h-9 w-9 text-[var(--text-muted)] mx-auto" />
          <h2 className="text-base font-bold">No workout plans available</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Create a workout plan or import the 4-Day Upper/Lower template first.
          </p>
          <Link href="/plans">
            <Button>Go to Workout Plans</Button>
          </Link>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {trainingDays.map((day) => (
            <Card key={day.id} className="flex flex-col justify-between overflow-hidden">
              <div>
                <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">
                      {selectedPlan.name} · v{selectedPlan.currentVersionNumber}
                    </span>
                    <h2 className="text-lg font-bold mt-0.5">{day.dayName}</h2>
                    {day.description && (
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        {day.description}
                      </p>
                    )}
                  </div>
                  {day.estimatedMinutes ? (
                    <span className="inline-flex items-center gap-1 text-xs font-mono text-[var(--text-muted)] shrink-0">
                      <Clock className="h-3.5 w-3.5" />
                      {day.estimatedMinutes}m
                    </span>
                  ) : null}
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  {day.exercises.map((ex, i) => (
                    <div
                      key={ex.id}
                      className="px-4 sm:px-5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-medium flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-[var(--text-muted)] shrink-0">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        {ex.imageUrl && (
                          <img
                            src={ex.imageUrl}
                            alt={ex.exerciseName}
                            className="w-10 h-7 rounded object-contain bg-[#13151a] border border-[var(--border-subtle)] shrink-0"
                            loading="lazy"
                          />
                        )}
                        <span className="truncate">{ex.exerciseName}</span>
                      </span>
                      <span className="font-mono text-[var(--text-secondary)] shrink-0">
                        {ex.plannedSets} ×{" "}
                        {ex.minReps === ex.maxReps ? ex.minReps : `${ex.minReps}–${ex.maxReps}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-2)]/50">
                <Button
                  className="w-full"
                  size="lg"
                  disabled={startingDayId === day.id}
                  onClick={() => handleStartDay(day.id, day.dayName)}
                >
                  <Play className="h-4 w-4 fill-current" />
                  {startingDayId === day.id ? "Preparing Session..." : `Start ${day.dayName}`}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
