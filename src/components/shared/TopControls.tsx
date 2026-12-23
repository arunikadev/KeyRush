"use client";

import React from "react";
import Link from "next/link";
import { Moon, Sun, EyeOff, Eye, Maximize2, Minimize2, Monitor, Shield } from "lucide-react";
import { useAppPreferences } from "@/components/providers/AppPreferencesProvider";

interface TopControlsProps {
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  showAdminLink?: boolean;
  showDisplayLink?: boolean;
  showArenaLink?: boolean;
}

export function TopControls({
  focusMode,
  onToggleFocusMode,
  showAdminLink = false,
  showDisplayLink = false,
  showArenaLink = false,
}: TopControlsProps) {
  const { theme, toggleTheme, vfxMode, toggleVfxMode } = useAppPreferences();

  return (
    <div className="flex flex-wrap items-center gap-2">
      {typeof focusMode === "boolean" && onToggleFocusMode && (
        <button
          type="button"
          onClick={onToggleFocusMode}
          className="kr-btn-inline"
          aria-pressed={focusMode}
          title="Sembunyikan atau tampilkan sidebar leaderboard"
        >
          {focusMode ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          <span className="hidden sm:inline">
            {focusMode ? "Tampilkan Sidebar" : "Focus Mode"}
          </span>
        </button>
      )}

      <button
        type="button"
        onClick={toggleVfxMode}
        className="kr-btn-inline"
        aria-pressed={vfxMode === "reduced"}
        title="Atur intensitas efek anime Sakuga VFX"
      >
        {vfxMode === "full" ? <Eye size={15} /> : <EyeOff size={15} />}
        <span>VFX: {vfxMode === "full" ? "ON" : "Reduced"}</span>
      </button>

      <button
        type="button"
        onClick={toggleTheme}
        className="kr-btn-inline"
        aria-label={
          theme === "dark" ? "Ganti ke Light Manga" : "Ganti ke Dark Sakuga"
        }
        title="Ganti tema Dark Sakuga / Light Manga"
      >
        {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
        <span className="hidden sm:inline">
          {theme === "dark" ? "Light" : "Dark"}
        </span>
      </button>

      {showArenaLink && (
        <Link href="/" className="kr-btn-inline no-underline">
          <span>Arena</span>
        </Link>
      )}

      {showDisplayLink && (
        <Link
          href="/display"
          target="_blank"
          className="kr-btn-inline no-underline"
        >
          <Monitor size={15} />
          <span>Proyektor</span>
        </Link>
      )}

      {showAdminLink && (
        <Link href="/admin" className="kr-btn-inline no-underline">
          <Shield size={15} />
          <span className="hidden md:inline">Admin</span>
        </Link>
      )}
    </div>
  );
}
