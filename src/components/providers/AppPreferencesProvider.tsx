"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type AppTheme = "dark" | "light";
export type VfxMode = "full" | "reduced";

interface AppPreferencesContextValue {
  theme: AppTheme;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
  vfxMode: VfxMode;
  setVfxMode: (next: VfxMode) => void;
  toggleVfxMode: () => void;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(
  null
);

export function AppPreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState<AppTheme>("dark");
  const [vfxMode, setVfxModeState] = useState<VfxMode>("full");

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("kr-theme");
    if (savedTheme === "light" || savedTheme === "dark") {
      setThemeState(savedTheme);
      document.documentElement.dataset.theme = savedTheme;
    } else {
      document.documentElement.dataset.theme = "dark";
    }

    const savedVfx = window.localStorage.getItem("kr-vfx");
    if (savedVfx === "full" || savedVfx === "reduced") {
      setVfxModeState(savedVfx);
      document.documentElement.dataset.vfx = savedVfx;
    } else if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVfxModeState("reduced");
      document.documentElement.dataset.vfx = "reduced";
    } else {
      document.documentElement.dataset.vfx = "full";
    }
  }, []);

  const setTheme = (next: AppTheme) => {
    setThemeState(next);
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem("kr-theme", next);
  };

  const setVfxMode = (next: VfxMode) => {
    setVfxModeState(next);
    document.documentElement.dataset.vfx = next;
    window.localStorage.setItem("kr-vfx", next);
  };

  return (
    <AppPreferencesContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme: () => setTheme(theme === "dark" ? "light" : "dark"),
        vfxMode,
        setVfxMode,
        toggleVfxMode: () =>
          setVfxMode(vfxMode === "full" ? "reduced" : "full"),
      }}
    >
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences(): AppPreferencesContextValue {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    throw new Error(
      "useAppPreferences must be used within AppPreferencesProvider"
    );
  }
  return ctx;
}
