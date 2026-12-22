import React from "react";
import { clsx } from "clsx";

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      style={{ boxShadow: "var(--shadow-card)" }}
      className={clsx(
        "rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-colors duration-150",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function Badge({
  variant = "neutral",
  className,
  children,
}: {
  variant?: "blue" | "accent" | "green" | "red" | "amber" | "neutral";
  className?: string;
  children: React.ReactNode;
}) {
  const styles = {
    blue: "bg-[var(--accent-soft)] text-[var(--accent-fg)] border-[var(--accent-border)]",
    accent: "bg-[var(--accent-soft)] text-[var(--accent-fg)] border-[var(--accent-border)]",
    green: "bg-[var(--positive-soft)] text-[var(--positive-fg)] border-[var(--positive-border)]",
    red: "bg-[var(--danger-soft)] text-[var(--danger-fg)] border-[var(--danger-border)]",
    amber: "bg-[var(--warning-soft)] text-[var(--warning-fg)] border-[var(--warning-border)]",
    neutral:
      "bg-[var(--bg-surface-2)] text-[var(--text-secondary)] border-[var(--border-subtle)]",
  }[variant];

  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-tight",
        styles,
        className
      )}
    >
      {children}
    </span>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success";
  size?: "sm" | "md" | "lg";
}) {
  const vClass = {
    primary:
      "bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-45",
    secondary:
      "bg-[var(--bg-surface-2)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)] disabled:opacity-45",
    ghost:
      "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-45",
    danger:
      "bg-[var(--danger)] text-white hover:opacity-90 disabled:opacity-45",
    success:
      "bg-[var(--positive)] text-white hover:opacity-90 disabled:opacity-45",
  }[variant];

  const sClass = {
    sm: "h-8 px-3 text-xs rounded-lg gap-1.5",
    md: "h-9 px-3.5 text-sm rounded-lg gap-2",
    lg: "h-11 px-5 text-sm rounded-xl gap-2",
  }[size];

  return (
    <button
      className={clsx(
        "inline-flex items-center justify-center font-medium transition-all duration-150 active:scale-[0.985] cursor-pointer disabled:cursor-not-allowed disabled:active:scale-100",
        vClass,
        sClass,
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={clsx(
        "w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)]",
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={clsx(
        "w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--text-primary)] transition-colors focus:border-[var(--accent)] focus:bg-[var(--bg-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-soft)]",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function LoadingSpinner({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-[var(--text-secondary)] animate-enter">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
      <p className="mt-3 text-xs font-medium tracking-wide uppercase text-[var(--text-muted)]">
        {label}
      </p>
    </div>
  );
}
