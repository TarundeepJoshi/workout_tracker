"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiFetch } from "@/lib/client-api";
import {
  PlanBuilder,
  type PlanBuilderInitialData,
} from "@/components/plans/PlanBuilder";
import { LoadingSpinner } from "@/components/ui/Primitives";

export default function EditPlanPage() {
  const params = useParams<{ planId: string }>();
  const [initial, setInitial] = useState<PlanBuilderInitialData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params.planId) return;
    apiFetch<any>(`/api/v1/workout-plans/${params.planId}`)
      .then((plan) => {
        setInitial({
          id: plan.id,
          name: plan.name,
          description: plan.description ?? "",
          goal: plan.goal,
          experienceLevel: plan.experienceLevel,
          scheduleType: plan.scheduleType ?? "weekly",
          status: plan.status,
          startDate: plan.startDate ?? "",
          endDate: plan.endDate ?? "",
          versions: plan.versions ?? [],
          days: (plan.days ?? []).map((d: any) => ({
            localId: d.id,
            dayName: d.dayName,
            dayType: d.dayType,
            description: d.description ?? "",
            estimatedMinutes: d.estimatedMinutes ?? null,
            exercises: (d.exercises ?? []).map((e: any) => ({
              localId: e.id,
              exerciseId: e.exerciseId,
              exerciseName: e.exerciseName,
              primaryMuscleName:
                e.muscles?.find((m: any) => m.role === "primary")?.muscleName ?? undefined,
              equipment: e.equipment,
              plannedSets: e.plannedSets,
              minReps: e.minReps,
              maxReps: e.maxReps,
              targetWeight: e.targetWeight ?? null,
              restSeconds: e.restSeconds ?? 120,
              tempo: e.tempo ?? "",
              notes: e.notes ?? "",
              showAdvanced: (e.customSets?.length ?? 0) > 0,
              customSets: (e.customSets ?? []).map((cs: any) => ({
                setOrder: cs.setOrder,
                targetReps: cs.targetReps,
                targetWeight: cs.targetWeight ?? null,
                targetRir: cs.targetRir ?? null,
                isWarmup: cs.isWarmup ?? false,
                setType: cs.setType ?? "working",
              })),
            })),
          })),
        });
      })
      .finally(() => setLoading(false));
  }, [params.planId]);

  if (loading || !initial) {
    return <LoadingSpinner label="Loading plan builder..." />;
  }

  return <PlanBuilder initial={initial} />;
}
