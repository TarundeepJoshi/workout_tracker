"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import { toDisplayWeight, toKg, type BodyweightLoadMode, type WeightUnit } from "@/lib/fitness-math";

export interface UserProfileData {
  id: string;
  userId: string;
  weightKg: number | null;
  heightCm: number | null;
  experienceLevel: string;
  preferredUnits: WeightUnit;
  timezone: string;
  bodyweightLoadMode: BodyweightLoadMode;
  defaultRestSeconds: number;
}

export interface AuthUserData {
  id: string;
  name: string;
  email: string;
}

interface AppContextValue {
  user: AuthUserData | null;
  profile: UserProfileData | null;
  loading: boolean;
  theme: "dark" | "light";
  setThemeMode: (mode: "dark" | "light") => void;
  toggleTheme: () => void;
  unit: WeightUnit;
  displayWeight: (weightKg: number | null | undefined) => string;
  convertWeightValue: (weightKg: number | null | undefined) => number | null;
  inputToKg: (displayVal: number) => number;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUserData | null>(null);
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  const applyThemeClass = useCallback((mode: "dark" | "light") => {
    document.documentElement.classList.toggle("light", mode === "light");
    document.documentElement.classList.toggle("dark", mode === "dark");
  }, []);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("ironpulse_theme") : null;
    if (saved === "light" || saved === "dark") {
      setTheme(saved);
      applyThemeClass(saved);
    } else if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: light)").matches
    ) {
      setTheme("light");
      applyThemeClass("light");
    } else {
      applyThemeClass("dark");
    }
  }, [applyThemeClass]);

  const setThemeMode = useCallback(
    (mode: "dark" | "light") => {
      setTheme(mode);
      if (typeof window !== "undefined") {
        localStorage.setItem("ironpulse_theme", mode);
      }
      applyThemeClass(mode);
    },
    [applyThemeClass]
  );

  const toggleTheme = useCallback(() => {
    setThemeMode(theme === "dark" ? "light" : "dark");
  }, [theme, setThemeMode]);

  const refreshAuth = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: AuthUserData; profile: UserProfileData | null }>(
        "/api/v1/auth/me"
      );
      setUser(data.user);
      setProfile(data.profile);
    } catch {
      setUser(null);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const logout = useCallback(async () => {
    await apiFetch("/api/v1/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setProfile(null);
  }, []);

  const unit: WeightUnit = profile?.preferredUnits === "lb" ? "lb" : "kg";

  const convertWeightValue = useCallback(
    (weightKg: number | null | undefined): number | null => {
      if (weightKg === null || weightKg === undefined) return null;
      return toDisplayWeight(weightKg, unit);
    },
    [unit]
  );

  const displayWeight = useCallback(
    (weightKg: number | null | undefined): string => {
      if (weightKg === null || weightKg === undefined) return "—";
      return `${toDisplayWeight(weightKg, unit)} ${unit}`;
    },
    [unit]
  );

  const inputToKg = useCallback(
    (displayVal: number): number => toKg(displayVal, unit),
    [unit]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        profile,
        loading,
        theme,
        setThemeMode,
        toggleTheme,
        unit,
        displayWeight,
        convertWeightValue,
        inputToKg,
        refreshAuth,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
