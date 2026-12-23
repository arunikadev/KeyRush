"use client";

import React, { useEffect } from "react";
import { Award, CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { SakugaButton } from "@/components/sakuga/SakugaControls";
import { fireSakugaMilestone } from "@/components/sakuga/loader";
import type { LeaderboardMode } from "@/db/schema";
import type { SubmittedAttemptDTO } from "@/components/shared/types";

interface ResultCardProps {
  result: SubmittedAttemptDTO;
  myRank: number | null;
  visibility: LeaderboardMode;
  canRetry: boolean;
  retryDisabledReason?: string | null;
  onRetry: () => void;
}

export function ResultCard({
  result,
  myRank,
  visibility,
  canRetry,
  retryDisabledReason,
  onRetry,
}: ResultCardProps) {
  useEffect(() => {
    if (result.isNewPersonalBest) {
      fireSakugaMilestone("personalBest");
    }
  }, [result.id, result.isNewPersonalBest]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Tab" && canRetry) {
        e.preventDefault();
        onRetry();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canRetry, onRetry]);

  return (
    <div className="kr-card p-6 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl">
            {result.isNewPersonalBest ? "NEW PERSONAL BEST!" : "HASIL PERCOBAAN"}
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-bold">
            {result.qualifiesForLeaderboard ? (
              <span
                className="inline-flex items-center gap-1 rounded-lg border-2 px-2.5 py-1"
                style={{
                  borderColor: "var(--kr-success)",
                  color: "var(--kr-success)",
                }}
              >
                <CheckCircle2 size={14} />
                Sah masuk leaderboard
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1 rounded-lg border-2 px-2.5 py-1"
                style={{
                  borderColor: "var(--kr-error)",
                  color: "var(--kr-error)",
                }}
              >
                <XCircle size={14} />
                Akurasi di bawah minimum ({result.minAccuracy}%), belum masuk leaderboard
              </span>
            )}

            {result.isNewPersonalBest && (
              <span
                className="inline-flex items-center gap-1 rounded-lg border-2 px-2.5 py-1"
                style={{
                  borderColor: "var(--sk-acc)",
                  color: "var(--sk-acc)",
                }}
              >
                <Award size={14} />
                Rekor Pribadi Baru
              </span>
            )}
          </div>
        </div>

        <div className="text-right">
          <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
            Peringkat Saat Ini
          </div>
          <div
            className="font-display text-2xl"
            style={{ color: "var(--sk-pri)" }}
          >
            {visibility === "VISIBLE"
              ? myRank
                ? `#${myRank}`
                : "Belum masuk"
              : visibility === "FROZEN"
                ? "Dibekukan"
                : "Disembunyikan"}
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="kr-card-flat p-4">
          <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
            Net WPM
          </div>
          <div
            className="mt-1 font-mono-typing text-4xl font-bold tabular-nums"
            style={{ color: "var(--sk-acc)" }}
          >
            {result.netWpm.toFixed(1)}
          </div>
        </div>

        <div className="kr-card-flat p-4">
          <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
            Akurasi
          </div>
          <div className="mt-1 font-mono-typing text-4xl font-bold tabular-nums">
            {result.accuracy.toFixed(1)}%
          </div>
        </div>

        <div className="kr-card-flat p-4">
          <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
            Raw WPM
          </div>
          <div className="mt-1 font-mono-typing text-3xl font-bold tabular-nums">
            {result.rawWpm.toFixed(1)}
          </div>
        </div>

        <div className="kr-card-flat p-4">
          <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
            Konsistensi
          </div>
          <div className="mt-1 font-mono-typing text-3xl font-bold tabular-nums">
            {result.consistency.toFixed(0)}%
          </div>
        </div>
      </div>

      <div
        className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t pt-4"
        style={{ borderColor: "var(--kr-border-subtle)" }}
      >
        <div
          className="font-mono-typing text-xs tabular-nums"
          style={{ color: "var(--sk-dim)" }}
        >
          Karakter (benar / salah / ekstra / terlewat):{" "}
          <strong style={{ color: "var(--sk-ink)" }}>{result.correctChars}</strong> /{" "}
          <strong style={{ color: "var(--kr-error)" }}>{result.incorrectChars}</strong> /{" "}
          <span>{result.extraChars}</span> / <span>{result.missedChars}</span>
        </div>

        <div className="flex flex-col items-end gap-1">
          <SakugaButton onClick={onRetry} disabled={!canRetry}>
            <span className="inline-flex items-center gap-1.5">
              <RotateCcw size={15} />
              Coba Lagi (Tab)
            </span>
          </SakugaButton>
          {!canRetry && retryDisabledReason && (
            <span className="text-xs" style={{ color: "var(--kr-error)" }}>
              {retryDisabledReason}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
