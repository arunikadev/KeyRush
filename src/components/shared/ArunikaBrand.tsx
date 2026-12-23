"use client";

import React from "react";

interface ArunikaBrandProps {
  badge?: string;
  size?: "sm" | "md" | "lg";
  showAttribution?: boolean;
}

export function ArunikaBrand({
  badge,
  size = "md",
  showAttribution = false,
}: ArunikaBrandProps) {
  const iconPx = size === "lg" ? 40 : size === "sm" ? 26 : 32;
  const textClass =
    size === "lg"
      ? "text-3xl sm:text-4xl"
      : size === "sm"
        ? "text-xl"
        : "text-2xl";

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-lg border-2 p-1"
        style={{
          width: iconPx + 6,
          height: iconPx + 6,
          borderColor: "var(--sk-ink)",
          backgroundColor: "var(--sk-card)",
          boxShadow: "2px 3px 0 var(--sk-soft)",
        }}
      >
        {/* Pure CSS theme swap via data-theme avoids SSR hydration flash */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/arunika-white.png"
          alt="Logo ArunikaDev"
          width={iconPx - 4}
          height={iconPx - 4}
          className="kr-logo-dark object-contain"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/arunika-black.png"
          alt="Logo ArunikaDev"
          width={iconPx - 4}
          height={iconPx - 4}
          className="kr-logo-light object-contain"
        />
      </span>

      <div className="flex flex-col leading-none">
        <div className="flex items-baseline gap-2">
          <span className={`font-display tracking-tight ${textClass}`}>
            KEY<span style={{ color: "var(--sk-acc)" }}>RUSH</span>
          </span>
          {badge && (
            <span
              className="font-display text-sm sm:text-base"
              style={{ color: "var(--sk-pri)" }}
            >
              {badge}
            </span>
          )}
        </div>
        {showAttribution && (
          <span
            className="mt-0.5 text-[11px] font-bold tracking-wide"
            style={{ color: "var(--sk-dim)" }}
          >
            by arunika.dev
          </span>
        )}
      </div>
    </div>
  );
}
