"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Award, Search, TrendingUp } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { useApp } from "@/components/providers/AppContext";
import { Badge, Card, Input, LoadingSpinner } from "@/components/ui/Primitives";
import { format } from "date-fns";

interface PRRecord {
  id: string;
  exerciseId: string;
  exerciseName: string;
  equipment: string;
  recordType: string;
  value: number;
  contextValue: string;
  achievedAt: string;
}

const RECORD_LABELS: Record<string, string> = {
  heaviest_weight: "Heaviest Weight",
  best_e1rm: "Best Est. 1RM",
  best_reps_at_weight: "Highest Reps",
  best_set_volume: "Best Set Volume",
  best_session_volume: "Best Session Volume",
};

export default function PersonalRecordsPage() {
  const { displayWeight } = useApp();
  const [records, setRecords] = useState<PRRecord[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<PRRecord[]>("/api/v1/personal-records")
      .then(setRecords)
      .finally(() => setLoading(false));
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<
      string,
      { exerciseId: string; exerciseName: string; equipment: string; items: PRRecord[] }
    >();
    for (const r of records) {
      if (search && !r.exerciseName.toLowerCase().includes(search.toLowerCase())) continue;
      const g = map.get(r.exerciseId) ?? {
        exerciseId: r.exerciseId,
        exerciseName: r.exerciseName,
        equipment: r.equipment,
        items: [],
      };
      g.items.push(r);
      map.set(r.exerciseId, g);
    }
    return Array.from(map.values()).sort((a, b) =>
      a.exerciseName.localeCompare(b.exerciseName)
    );
  }, [records, search]);

  if (loading) return <LoadingSpinner label="Loading personal records" />;

  return (
    <div className="space-y-6 animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Milestones
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5">Personal Records</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Exercise-specific strength milestones derived strictly from confirmed working sets.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 absolute left-3 top-2.5 text-[var(--text-muted)]" />
          <Input
            placeholder="Filter by exercise..."
            className="!pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {grouped.length === 0 ? (
        <Card className="p-10 text-center space-y-2">
          <Award className="h-9 w-9 text-[var(--warning-fg)] mx-auto" />
          <h2 className="text-base font-bold">No Personal Records yet</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Complete working sets during a workout session to automatically unlock PRs.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {grouped.map((group) => (
            <Card key={group.exerciseId} className="overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold">{group.exerciseName}</h2>
                  <p className="text-xs text-[var(--text-muted)] capitalize">
                    {group.equipment}
                  </p>
                </div>
                <Link
                  href={`/exercises/${group.exerciseId}`}
                  className="text-xs font-medium text-[var(--accent-fg)] hover:underline inline-flex items-center gap-1"
                >
                  <TrendingUp className="h-3.5 w-3.5" /> Progression
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-[var(--border-subtle)]">
                {group.items.map((pr) => (
                  <div
                    key={pr.id}
                    className="bg-[var(--bg-surface)] p-3.5 flex flex-col justify-between"
                  >
                    <div>
                      <Badge variant="amber">
                        <Award className="h-3 w-3" />
                        {RECORD_LABELS[pr.recordType] ?? pr.recordType}
                      </Badge>
                    </div>
                    <p className="text-lg font-bold tabular-nums mt-2">
                      {pr.recordType === "best_reps_at_weight"
                        ? `${pr.value} reps`
                        : displayWeight(pr.value)}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {pr.contextValue} · {format(new Date(pr.achievedAt), "MMM d, yyyy")}
                    </p>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
