"use client";

import React, { useState } from "react";
import { Activity, ArrowRight, CheckCircle2, Dumbbell } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { useApp } from "@/components/providers/AppContext";
import { Button, Card, Input } from "@/components/ui/Primitives";
import { ThemeSegmentedSwitch } from "@/components/ui/ThemeSwitch";

export function AuthScreen() {
  const { refreshAuth } = useApp();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [includeStarterPlan, setIncludeStarterPlan] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDemoLogin() {
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch("/api/v1/auth/demo", { method: "POST" });
      await refreshAuth();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start demo");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === "login") {
        await apiFetch("/api/v1/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
      } else {
        await apiFetch("/api/v1/auth/register", {
          method: "POST",
          body: JSON.stringify({
            name,
            email,
            password,
            includeStarterPlan,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
          }),
        });
      }
      await refreshAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col overflow-x-hidden">
      {/* Minimal Top Bar */}
      <header className="h-14 px-4 sm:px-6 md:px-10 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-[var(--accent)] flex items-center justify-center text-white">
            <Dumbbell className="h-4 w-4" />
          </div>
          <span className="font-bold tracking-tight text-sm">IronPulse</span>
        </div>
        <ThemeSegmentedSwitch />
      </header>

      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 md:p-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center animate-enter">
          {/* Left Editorial Column */}
          <div className="lg:col-span-7 min-w-0 space-y-4 sm:space-y-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-fg)]">
              Strength & Hypertrophy Training Log
            </p>

            <h1 className="text-2xl sm:text-3xl md:text-5xl font-bold tracking-tight leading-[1.12]">
              Plan the split.
              <br />
              Log every working set.
              <br />
              <span className="text-[var(--text-secondary)]">See what actually works.</span>
            </h1>

            <p className="text-sm md:text-base text-[var(--text-secondary)] max-w-lg leading-relaxed">
              Built for lifters who want clean data without noise. Versioned training plans,
              snapshot-protected workout sessions, live rest timers, and accurate volume and
              estimated 1RM analytics.
            </p>

            {/* Realistic Mini Training Table Preview instead of generic icon cards */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden max-w-lg">
              <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-2)] flex items-center justify-between text-xs">
                <span className="font-semibold">Monday — Upper A</span>
                <span className="font-mono text-[var(--text-muted)]">4-Day Upper/Lower · v1</span>
              </div>
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                {[
                  { ex: "Bench Press", target: "4 × 3–5", actual: "55 kg × 5", delta: "+2.5 kg" },
                  { ex: "Pull-ups", target: "3 × 6–8", actual: "BW × 8", delta: "Matched" },
                  { ex: "Incline Press", target: "3 × 6–8", actual: "20 kg × 8", delta: "+1 rep" },
                ].map((row) => (
                  <div key={row.ex} className="px-4 py-2.5 flex items-center justify-between">
                    <div>
                      <span className="font-medium block">{row.ex}</span>
                      <span className="text-[11px] text-[var(--text-muted)]">{row.target}</span>
                    </div>
                    <div className="text-right font-mono">
                      <span className="font-semibold block">{row.actual}</span>
                      <span className="text-[11px] text-[var(--positive-fg)]">{row.delta}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Auth Form Card */}
          <Card className="lg:col-span-5 min-w-0 p-5 sm:p-6 md:p-7 space-y-5">
            <div className="space-y-1">
              <h2 className="text-lg font-bold tracking-tight">
                {mode === "login" ? "Sign in to your log" : "Create your training account"}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Explore with pre-loaded 4-week training data or start fresh.
              </p>
            </div>

            <Button
              type="button"
              onClick={handleDemoLogin}
              disabled={submitting}
              size="lg"
              className="w-full justify-between"
            >
              <span>Try Demo Account (4-Day Upper/Lower)</span>
              <ArrowRight className="h-4 w-4" />
            </Button>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-[var(--border-subtle)]" />
              <span className="mx-3 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                or
              </span>
              <div className="flex-grow border-t border-[var(--border-subtle)]" />
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--bg-surface-2)] p-1 border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === "login"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === "register"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                Register
              </button>
            </div>

            {error && (
              <div className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger-fg)]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === "register" && (
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Full Name
                  </label>
                  <Input
                    type="text"
                    required
                    placeholder="Alex Mercer"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Email
                </label>
                <Input
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Password
                </label>
                <Input
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              {mode === "register" && (
                <label className="flex items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeStarterPlan}
                    onChange={(e) => setIncludeStarterPlan(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span className="text-xs text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)] block">
                      Include 4-Day Upper/Lower starter plan
                    </strong>
                    Editable template — create any custom split anytime.
                  </span>
                </label>
              )}

              <Button type="submit" disabled={submitting} className="w-full" variant="secondary">
                {submitting ? (
                  <>
                    <Activity className="h-4 w-4 animate-spin" />
                    Signing in...
                  </>
                ) : mode === "login" ? (
                  "Sign In"
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Create Account
                  </>
                )}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
