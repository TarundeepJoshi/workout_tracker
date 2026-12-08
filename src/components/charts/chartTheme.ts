"use client";

import React from "react";

export const CHART_COLORS = {
  accent: "#f97316",
  emerald: "#10b981",
  slateBlue: "#3b82f6",
  violet: "#8b5cf6",
  teal: "#14b8a6",
  amber: "#eab308",
  rose: "#f43f5e",
  muted: "#64748b",
};

export const MUSCLE_PALETTE = [
  "#f97316",
  "#10b981",
  "#3b82f6",
  "#eab308",
  "#14b8a6",
  "#8b5cf6",
  "#ec4899",
  "#64748b",
];

export const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "var(--bg-surface)",
  border: "1px solid var(--border-strong)",
  borderRadius: "10px",
  color: "var(--text-primary)",
  fontSize: "12px",
  boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
};

export const TOOLTIP_LABEL_STYLE: React.CSSProperties = {
  color: "var(--text-secondary)",
  fontWeight: 600,
  marginBottom: "4px",
};
