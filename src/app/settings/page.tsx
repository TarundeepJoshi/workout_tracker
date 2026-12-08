"use client";

import React, { useEffect, useState } from "react";
import { Check, Save, Settings as SettingsIcon } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { useApp } from "@/components/providers/AppContext";
import { Button, Card, Input, Select } from "@/components/ui/Primitives";
import { ThemeSegmentedSwitch } from "@/components/ui/ThemeSwitch";

export default function SettingsPage() {
  const { user, profile, refreshAuth } = useApp();

  const [name, setName] = useState(user?.name ?? "");
  const [preferredUnits, setPreferredUnits] = useState<"kg" | "lb">(
    profile?.preferredUnits ?? "kg"
  );
  const [timezone, setTimezone] = useState(profile?.timezone ?? "UTC");
  const [experienceLevel, setExperienceLevel] = useState(
    profile?.experienceLevel ?? "intermediate"
  );
  const [bodyweightLoadMode, setBodyweightLoadMode] = useState(
    profile?.bodyweightLoadMode ?? "added_load"
  );
  const [defaultRestSeconds, setDefaultRestSeconds] = useState(
    profile?.defaultRestSeconds ?? 120
  );
  const [weightKg, setWeightKg] = useState(
    profile?.weightKg !== null && profile?.weightKg !== undefined
      ? String(profile.weightKg)
      : ""
  );
  const [heightCm, setHeightCm] = useState(
    profile?.heightCm !== null && profile?.heightCm !== undefined
      ? String(profile.heightCm)
      : ""
  );

  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    if (user) setName(user.name);
    if (profile) {
      setPreferredUnits(profile.preferredUnits);
      setTimezone(profile.timezone);
      setExperienceLevel(profile.experienceLevel);
      setBodyweightLoadMode(profile.bodyweightLoadMode);
      setDefaultRestSeconds(profile.defaultRestSeconds);
      setWeightKg(profile.weightKg !== null ? String(profile.weightKg) : "");
      setHeightCm(profile.heightCm !== null ? String(profile.heightCm) : "");
    }
  }, [user, profile]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    try {
      await apiFetch("/api/v1/auth/me", {
        method: "PUT",
        body: JSON.stringify({
          name,
          preferredUnits,
          timezone,
          experienceLevel,
          bodyweightLoadMode,
          defaultRestSeconds: Number(defaultRestSeconds) || 120,
          weightKg: weightKg ? Number(weightKg) : null,
          heightCm: heightCm ? Number(heightCm) : null,
        }),
      });
      await refreshAuth();
      setSavedBanner(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6 animate-enter">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
          Preferences
        </p>
        <h1 className="text-2xl font-bold tracking-tight mt-0.5">Settings</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Configure units, timezone aggregation, bodyweight volume rules, and theme.
        </p>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSave} className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2">
              <SettingsIcon className="h-4 w-4 text-[var(--accent-fg)]" />
              <h2 className="text-sm font-bold">Profile, Units &amp; Appearance</h2>
            </div>

            <ThemeSegmentedSwitch />
          </div>

          {savedBanner && (
            <div className="rounded-lg border border-[var(--positive-border)] bg-[var(--positive-soft)] px-4 py-2.5 text-xs text-[var(--positive-fg)] flex items-center gap-2">
              <Check className="h-4 w-4" />
              Preferences saved and applied across analytics &amp; logging.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Full Name
              </label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Preferred Display Units
              </label>
              <Select
                value={preferredUnits}
                onChange={(e) => setPreferredUnits(e.target.value as "kg" | "lb")}
              >
                <option value="kg">Kilograms (kg)</option>
                <option value="lb">Pounds (lb)</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Timezone (for Daily/Weekly Aggregation)
              </label>
              <Select value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                <option value="UTC">UTC</option>
                <option value="America/New_York">America/New_York</option>
                <option value="America/Chicago">America/Chicago</option>
                <option value="America/Los_Angeles">America/Los_Angeles</option>
                <option value="Europe/London">Europe/London</option>
                <option value="Europe/Berlin">Europe/Berlin</option>
                <option value="Asia/Kolkata">Asia/Kolkata</option>
                <option value="Asia/Tokyo">Asia/Tokyo</option>
                <option value="Australia/Sydney">Australia/Sydney</option>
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
                Bodyweight Exercise Load Model
              </label>
              <Select
                value={bodyweightLoadMode}
                onChange={(e) =>
                  setBodyweightLoadMode(
                    e.target.value as "added_load" | "bodyweight_only" | "estimated_effective"
                  )
                }
              >
                <option value="added_load">Added External Load Only (e.g. +10 kg dip belt)</option>
                <option value="estimated_effective">Estimated Effective BW (68% BW + external)</option>
                <option value="bodyweight_only">Full Bodyweight + External Load</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Default Rest Timer (seconds)
              </label>
              <Input
                type="number"
                min={15}
                max={600}
                value={defaultRestSeconds}
                onChange={(e) => setDefaultRestSeconds(Number(e.target.value) || 120)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Bodyweight (kg)
              </label>
              <Input
                type="number"
                step="0.1"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Height (cm)
              </label>
              <Input
                type="number"
                step="0.5"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end pt-3 border-t border-[var(--border-subtle)]">
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Settings"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
