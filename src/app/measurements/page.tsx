"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Plus, Ruler, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { useApp } from "@/components/providers/AppContext";
import { Badge, Button, Card, Input, LoadingSpinner, Select } from "@/components/ui/Primitives";
import {
  CHART_COLORS,
  TOOLTIP_LABEL_STYLE,
  TOOLTIP_STYLE,
} from "@/components/charts/chartTheme";
import { format } from "date-fns";

interface MeasurementItem {
  id: string;
  measurementType: string;
  value: number;
  unit: string;
  notes: string;
  recordedAt: string;
}

const MEASUREMENT_TYPES = [
  { value: "bodyweight", label: "Bodyweight", defaultUnit: "kg" },
  { value: "height", label: "Height", defaultUnit: "cm" },
  { value: "chest", label: "Chest", defaultUnit: "cm" },
  { value: "waist", label: "Waist", defaultUnit: "cm" },
  { value: "arm", label: "Arm", defaultUnit: "cm" },
  { value: "thigh", label: "Thigh", defaultUnit: "cm" },
  { value: "calf", label: "Calf", defaultUnit: "cm" },
];

export default function MeasurementsPage() {
  const { unit } = useApp();
  const [items, setItems] = useState<MeasurementItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [measurementType, setMeasurementType] = useState("bodyweight");
  const [value, setValue] = useState("");
  const [mUnit, setMUnit] = useState<string>(unit);
  const [notes, setNotes] = useState("");
  const [chartType, setChartType] = useState("bodyweight");
  const [saving, setSaving] = useState(false);

  async function loadMeasurements() {
    setLoading(true);
    try {
      const data = await apiFetch<MeasurementItem[]>("/api/v1/measurements");
      setItems(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMeasurements();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!value) return;
    setSaving(true);
    try {
      await apiFetch("/api/v1/measurements", {
        method: "POST",
        body: JSON.stringify({
          measurementType,
          value: Number(value),
          unit: mUnit,
          notes,
        }),
      });
      setValue("");
      setNotes("");
      await loadMeasurements();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    await apiFetch(`/api/v1/measurements?id=${id}`, { method: "DELETE" });
    await loadMeasurements();
  }

  const chartSeries = useMemo(() => {
    return items
      .filter((i) => i.measurementType === chartType)
      .slice()
      .sort((a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime())
      .map((i) => ({
        date: format(new Date(i.recordedAt), "MMM d"),
        value: i.value,
        unit: i.unit,
      }));
  }, [items, chartType]);

  const latestByType = useMemo(() => {
    const map = new Map<string, MeasurementItem>();
    for (const i of items) {
      if (!map.has(i.measurementType)) map.set(i.measurementType, i);
    }
    return map;
  }, [items]);

  if (loading) return <LoadingSpinner label="Loading body measurements" />;

  return (
    <div className="space-y-6 animate-enter">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
          Anthropometrics
        </p>
        <h1 className="text-2xl font-bold tracking-tight mt-0.5">Body Measurements</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Track bodyweight and body-part progress separately from workout set records.
        </p>
      </div>

      <Card className="overflow-hidden">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7">
          {MEASUREMENT_TYPES.map((mt, idx) => {
            const latest = latestByType.get(mt.value);
            return (
              <div
                key={mt.value}
                className={`p-3.5 border-[var(--border-subtle)] ${
                  idx % 2 === 0 ? "border-r sm:border-r" : "sm:border-r"
                } ${idx < 6 ? "border-b lg:border-b-0" : ""} ${
                  idx === MEASUREMENT_TYPES.length - 1 ? "col-span-2 sm:col-span-1 lg:border-r-0" : ""
                }`}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] truncate">
                  {mt.label}
                </p>
                <p className="text-lg font-bold tabular-nums mt-1 truncate">
                  {latest ? `${latest.value} ${latest.unit}` : "—"}
                </p>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        <Card className="lg:col-span-4 min-w-0 p-4 sm:p-5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Ruler className="h-4 w-4 text-[var(--accent-fg)]" />
            Log Measurement
          </h2>
          <form onSubmit={handleAdd} className="space-y-3">
            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Measurement Type
              </label>
              <Select
                value={measurementType}
                onChange={(e) => {
                  const val = e.target.value;
                  setMeasurementType(val);
                  const found = MEASUREMENT_TYPES.find((t) => t.value === val);
                  if (found) setMUnit(found.value === "bodyweight" ? unit : found.defaultUnit);
                }}
              >
                {MEASUREMENT_TYPES.map((mt) => (
                  <option key={mt.value} value={mt.value}>
                    {mt.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Value
                </label>
                <Input
                  type="number"
                  step="0.1"
                  required
                  placeholder="77.4"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  Unit
                </label>
                <Select value={mUnit} onChange={(e) => setMUnit(e.target.value)}>
                  <option value="kg">kg</option>
                  <option value="lb">lb</option>
                  <option value="cm">cm</option>
                  <option value="in">in</option>
                </Select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Notes (optional)
              </label>
              <Input
                placeholder="Morning fasted weight..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={saving}>
              <Plus className="h-4 w-4" />
              {saving ? "Saving..." : "Save Entry"}
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-8 min-w-0 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h2 className="text-sm font-bold">Measurement Trend</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Progression over recorded check-ins
              </p>
            </div>
            <Select
              className="w-full sm:w-40"
              value={chartType}
              onChange={(e) => setChartType(e.target.value)}
            >
              {MEASUREMENT_TYPES.map((mt) => (
                <option key={mt.value} value={mt.value}>
                  {mt.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="h-60 sm:h-64 w-full min-w-0">
            {chartSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="date"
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
                    domain={["auto", "auto"]}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} />
                  <Line
                    type="monotone"
                    dataKey="value"
                    name={chartType}
                    stroke={CHART_COLORS.accent}
                    strokeWidth={2.2}
                    dot={{ r: 3.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-[var(--text-muted)]">
                No entries logged for {chartType} yet.
              </div>
            )}
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <h2 className="text-sm font-bold">Measurement Log</h2>
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 text-xs hover:bg-[var(--bg-surface-2)]/50 transition-colors"
            >
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
                <Badge variant="neutral" className="capitalize shrink-0">
                  {item.measurementType}
                </Badge>
                <span className="font-mono font-bold text-sm shrink-0">
                  {item.value} {item.unit}
                </span>
                {item.notes && (
                  <span className="text-[var(--text-secondary)] truncate max-w-[200px] sm:max-w-none">
                    {item.notes}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 shrink-0 ml-auto">
                <span className="text-[var(--text-muted)]">
                  {format(new Date(item.recordedAt), "MMM d, yyyy")}
                </span>
                <button
                  onClick={() => handleDelete(item.id)}
                  className="text-[var(--text-muted)] hover:text-[var(--danger-fg)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
