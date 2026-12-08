"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BarChart3,
  CalendarClock,
  ClipboardList,
  Dumbbell,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  Play,
  Ruler,
  Settings,
  X,
} from "lucide-react";
import { clsx } from "clsx";
import { useApp } from "@/components/providers/AppContext";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { LoadingSpinner } from "@/components/ui/Primitives";
import { ThemeSegmentedSwitch } from "@/components/ui/ThemeSwitch";

const NAV_GROUPS = [
  {
    label: "Training",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard },
      { href: "/workout", label: "Start Workout", icon: Play },
      { href: "/plans", label: "Workout Plans", icon: ClipboardList },
      { href: "/exercises", label: "Exercise Library", icon: Library },
    ],
  },
  {
    label: "Progress",
    items: [
      { href: "/history", label: "Workout History", icon: CalendarClock },
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/records", label: "Personal Records", icon: Award },
      { href: "/measurements", label: "Body Metrics", icon: Ruler },
    ],
  },
  {
    label: "Account",
    items: [{ href: "/settings", label: "Settings", icon: Settings }],
  },
];

const MOBILE_PRIMARY_NAV = [
  { href: "/", label: "Home", icon: LayoutDashboard },
  { href: "/plans", label: "Plans", icon: ClipboardList },
  { href: "/workout", label: "Train", icon: Play },
  { href: "/history", label: "History", icon: CalendarClock },
  { href: "/analytics", label: "Stats", icon: BarChart3 },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, unit, logout } = useApp();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-app)]">
        <LoadingSpinner label="Loading workspace" />
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <div className="min-h-screen flex bg-[var(--bg-app)] text-[var(--text-primary)] overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] z-30">
        <div className="flex items-center justify-between px-5 h-14 border-b border-[var(--border-subtle)]">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[var(--accent)] flex items-center justify-center text-white">
              <Dumbbell className="h-4 w-4" />
            </div>
            <span className="font-bold tracking-tight text-sm">IronPulse</span>
          </Link>
          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]">
            {unit}
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)] mb-1.5">
                {group.label}
              </p>
              {group.items.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={clsx(
                      "relative flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors",
                      active
                        ? "bg-[var(--bg-surface-2)] text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/60 hover:text-[var(--text-primary)]"
                    )}
                  >
                    {active && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-[var(--accent)]" />
                    )}
                    <item.icon
                      className={clsx(
                        "h-4 w-4 shrink-0",
                        active ? "text-[var(--accent-fg)]" : "text-[var(--text-muted)]"
                      )}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[var(--border-subtle)] space-y-2.5">
          <div className="px-2.5 py-2 rounded-lg bg-[var(--bg-surface-2)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{user.name}</p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">{user.email}</p>
            </div>
          </div>

          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] hover:text-[var(--danger-fg)] hover:bg-[var(--danger-soft)] transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area — min-w-0 prevents flex/grid children from overflowing mobile screens */}
      <div className="flex-1 min-w-0 w-full lg:pl-60 flex flex-col min-h-screen pb-20 lg:pb-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 h-14 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-3 sm:px-5 lg:px-8 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer shrink-0"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link href="/" className="flex items-center gap-2 lg:hidden min-w-0">
              <div className="h-7 w-7 rounded-lg bg-[var(--accent)] flex items-center justify-center text-white shrink-0">
                <Dumbbell className="h-3.5 w-3.5" />
              </div>
              <span className="font-bold text-sm tracking-tight truncate">IronPulse</span>
            </Link>
            <span className="hidden lg:inline-block text-xs text-[var(--text-muted)]">
              Training Log &amp; Performance Analytics
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <ThemeSegmentedSwitch />
            </div>
            <div className="sm:hidden">
              <ThemeSegmentedSwitch compact />
            </div>

            <Link
              href="/workout"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold px-3 sm:px-3.5 py-2 transition-all active:scale-[0.985]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span className="hidden xs:inline sm:inline">Start Workout</span>
              <span className="sm:hidden">Train</span>
            </Link>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 min-w-0 w-full p-3.5 sm:p-5 lg:p-8 max-w-[1320px] mx-auto overflow-x-clip">
          {children}
        </main>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[82vw] bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] h-full flex flex-col p-4 z-10">
            <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-[var(--accent)] flex items-center justify-center text-white">
                  <Dumbbell className="h-4 w-4" />
                </div>
                <span className="font-bold text-sm">IronPulse</span>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 py-4 space-y-4 overflow-y-auto">
              {NAV_GROUPS.map((group) => (
                <div key={group.label} className="space-y-1">
                  <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {group.label}
                  </p>
                  {group.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={clsx(
                        "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium",
                        isActive(item.href)
                          ? "bg-[var(--bg-surface-2)] text-[var(--accent-fg)]"
                          : "text-[var(--text-secondary)]"
                      )}
                    >
                      <item.icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </Link>
                  ))}
                </div>
              ))}
            </nav>

            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
              <div className="flex justify-between items-center px-1">
                <span className="text-xs text-[var(--text-muted)]">Appearance</span>
                <ThemeSegmentedSwitch />
              </div>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  logout();
                }}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger-fg)] text-sm font-medium"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 lg:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md grid grid-cols-5 h-16">
        {MOBILE_PRIMARY_NAV.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={clsx(
                "flex flex-col items-center justify-center gap-1 text-[10px] font-medium min-w-0",
                active ? "text-[var(--accent-fg)]" : "text-[var(--text-muted)]"
              )}
            >
              <item.icon className="h-5 w-5" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
