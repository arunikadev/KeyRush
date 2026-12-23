"use client";

import React from "react";
import {
  AlertTriangle,
  Ban,
  EyeOff,
  Lock,
  RotateCcw,
  Snowflake,
  Trash2,
  Trophy,
} from "lucide-react";
import {
  formatTimeClock,
  type LeaderboardEntryDTO,
  type LeaderboardPayloadDTO,
} from "@/components/shared/types";

interface LeaderboardPanelProps {
  data: LeaderboardPayloadDTO | null;
  loading?: boolean;
  error?: string | null;
  mode?: "compact" | "admin" | "stage";
  currentParticipantId?: string | null;
  onDeleteAttempt?: (attemptId: string) => void;
  onToggleDisqualify?: (participantId: string, nextValue: boolean) => void;
}

function PodiumBanner({
  entries,
  stage,
}: {
  entries: LeaderboardEntryDTO[];
  stage: boolean;
}) {
  const top3 = entries.filter((e) => !e.isDisqualified).slice(0, 3);
  if (top3.length === 0) return null;

  const order = [top3[1], top3[0], top3[2]].filter(
    Boolean
  ) as LeaderboardEntryDTO[];

  return (
    <div
      className={`grid grid-cols-1 gap-3 sm:grid-cols-3 ${stage ? "mb-6" : "mb-4"}`}
    >
      {order.map((item) => {
        const isFirst = item.rank === 1;
        return (
          <div
            key={item.participantId}
            className="kr-card flex flex-col justify-between p-4"
            style={{
              borderColor: isFirst ? "var(--sk-acc)" : "var(--sk-ink)",
              transform: isFirst ? "translateY(-4px)" : undefined,
            }}
          >
            <div className="flex items-center justify-between">
              <span
                className="font-display text-lg"
                style={{
                  color: isFirst ? "var(--sk-acc)" : "var(--sk-pri)",
                }}
              >
                #{item.rank}
              </span>
              {isFirst && (
                <Trophy size={18} style={{ color: "var(--sk-acc)" }} />
              )}
            </div>
            <div className="mt-2">
              <div
                className={`truncate font-bold ${stage ? "text-xl" : "text-base"}`}
              >
                {item.displayName}
              </div>
              {item.identifier && (
                <div
                  className="truncate text-xs"
                  style={{ color: "var(--sk-dim)" }}
                >
                  {item.identifier}
                </div>
              )}
            </div>
            <div className="mt-3 flex items-baseline justify-between border-t pt-2" style={{ borderColor: "var(--kr-border-subtle)" }}>
              <span
                className={`font-mono-typing font-bold tabular-nums ${stage ? "text-3xl" : "text-2xl"}`}
                style={{ color: isFirst ? "var(--sk-acc)" : "var(--sk-ink)" }}
              >
                {item.netWpm.toFixed(1)}
                <span className="ml-1 text-xs font-medium" style={{ color: "var(--sk-dim)" }}>
                  WPM
                </span>
              </span>
              <span
                className="font-mono-typing text-xs font-semibold tabular-nums"
                style={{ color: "var(--sk-dim)" }}
              >
                {item.accuracy.toFixed(1)}%
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function LeaderboardPanel({
  data,
  loading = false,
  error = null,
  mode = "compact",
  currentParticipantId = null,
  onDeleteAttempt,
  onToggleDisqualify,
}: LeaderboardPanelProps) {
  const isAdmin = mode === "admin";
  const isStage = mode === "stage";

  if (loading && !data) {
    return (
      <div className="kr-card p-5">
        <p className="text-sm font-semibold" style={{ color: "var(--sk-dim)" }}>
          Memuat klasemen dari Neon Postgres...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="kr-card p-5">
        <p className="text-sm font-semibold" style={{ color: "var(--kr-error)" }}>
          {error}
        </p>
      </div>
    );
  }

  if (!data) return null;

  // Public / Stage HIDDEN state (zero data leaked from API)
  if (!isAdmin && data.visibility === "HIDDEN") {
    return (
      <div className="kr-card flex flex-col items-center justify-center p-8 text-center">
        <div
          className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-2"
          style={{
            borderColor: "var(--sk-acc)",
            backgroundColor: "var(--kr-surface)",
            color: "var(--sk-acc)",
          }}
        >
          <EyeOff size={28} />
        </div>
        <h3 className={`font-display ${isStage ? "text-3xl" : "text-xl"}`}>
          LEADERBOARD DISEMBUNYIKAN
        </h3>
        <p
          className={`mt-2 max-w-md ${isStage ? "text-lg" : "text-sm"}`}
          style={{ color: "var(--sk-dim)" }}
        >
          {data.triggeredByAuto
            ? "Mode Auto-Hide aktif di menit terakhir. Terus kejar WPM terbaikmu sampai pengumuman akhir dari Admin."
            : "Admin sedang menyembunyikan klasemen sementara. Skor kamu tetap tercatat di server untuk pengumuman akhir."}
        </p>
        <div
          className="mt-4 inline-flex items-center gap-2 rounded-lg border-2 px-3 py-1.5 text-xs font-bold"
          style={{
            borderColor: "var(--kr-border-subtle)",
            color: "var(--sk-dim)",
          }}
        >
          <Lock size={14} />
          <span>{data.totalParticipants} peserta terdaftar di sesi ini</span>
        </div>
      </div>
    );
  }

  const showPodium = data.eventStatus === "REVEALED" && data.entries.length > 0;

  return (
    <div className="kr-card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className={`font-display ${isStage ? "text-2xl" : "text-lg"}`}>
            {isAdmin
              ? "LIVE ADMIN LEADERBOARD"
              : data.eventStatus === "REVEALED"
                ? "KLASEMEN FINAL"
                : "LIVE LEADERBOARD"}
          </h3>
          <p className="text-xs" style={{ color: "var(--sk-dim)" }}>
            {data.totalParticipants} peserta terdaftar
            {!isAdmin && data.myRank ? ` · Peringkat kamu: #${data.myRank}` : ""}
          </p>
        </div>

        {isAdmin && (
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-bold"
            style={{
              borderColor:
                data.userEffectiveVisibility === "VISIBLE"
                  ? "var(--kr-success)"
                  : "var(--sk-acc)",
              color:
                data.userEffectiveVisibility === "VISIBLE"
                  ? "var(--kr-success)"
                  : "var(--sk-acc)",
            }}
          >
            {data.userEffectiveVisibility === "VISIBLE" && "User melihat: LIVE"}
            {data.userEffectiveVisibility === "FROZEN" &&
              `User melihat: FROZEN${data.triggeredByAuto ? " (Auto)" : ""}`}
            {data.userEffectiveVisibility === "HIDDEN" &&
              `User melihat: HIDDEN${data.triggeredByAuto ? " (Auto)" : ""}`}
          </span>
        )}
      </div>

      {/* Public / Stage FROZEN notice banner */}
      {!isAdmin && data.visibility === "FROZEN" && (
        <div
          className="mb-4 flex items-center gap-2.5 rounded-xl border-2 px-3.5 py-2.5 text-xs font-bold sm:text-sm"
          style={{
            borderColor: "var(--sk-acc)",
            backgroundColor: "var(--kr-surface)",
            color: "var(--sk-acc)",
          }}
        >
          <Snowflake size={18} className="shrink-0" />
          <span>
            Leaderboard dibekukan{" "}
            {data.frozenAt ? `sejak ${formatTimeClock(data.frozenAt)}` : ""}.
            Skor terbaru tetap dihitung di server dan baru tampil saat Reveal.
          </span>
        </div>
      )}

      {showPodium && <PodiumBanner entries={data.entries} stage={isStage} />}

      {data.entries.length === 0 ? (
        <div
          className="rounded-xl border-2 border-dashed p-6 text-center text-sm"
          style={{
            borderColor: "var(--kr-border-subtle)",
            color: "var(--sk-dim)",
          }}
        >
          {data.eventStatus === "LOBBY"
            ? "Belum ada skor. Sesi akan dimulai begitu Admin menekan tombol Start Event."
            : "Belum ada percobaan yang memenuhi akurasi minimum. Selesaikan 1 test untuk mengisi papan peringkat."}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr
                className="border-b-2 text-xs uppercase"
                style={{
                  borderColor: "var(--kr-border-subtle)",
                  color: "var(--sk-dim)",
                }}
              >
                <th className="py-2 pr-2">#</th>
                <th className="py-2 pr-2">Peserta</th>
                <th className="py-2 pr-2 text-right">WPM</th>
                <th className="py-2 pr-2 text-right">Akurasi</th>
                {(isAdmin || isStage) && (
                  <th className="hidden py-2 pr-2 text-right sm:table-cell">
                    Raw
                  </th>
                )}
                {(isAdmin || isStage) && (
                  <th className="hidden py-2 pr-2 text-right md:table-cell">
                    Try
                  </th>
                )}
                {isAdmin && <th className="py-2 text-right">Moderasi</th>}
              </tr>
            </thead>
            <tbody>
              {data.entries.map((row) => {
                const isMe =
                  currentParticipantId !== null &&
                  row.participantId === currentParticipantId;
                return (
                  <tr
                    key={`${row.participantId}-${row.bestAttemptId}`}
                    className="border-b last:border-b-0"
                    style={{
                      borderColor: "var(--kr-border-subtle)",
                      backgroundColor: isMe
                        ? "var(--kr-surface-2)"
                        : undefined,
                      opacity: row.isDisqualified ? 0.55 : 1,
                    }}
                  >
                    <td
                      className={`py-2.5 pr-2 font-mono-typing font-bold tabular-nums ${isStage ? "text-xl" : "text-sm"}`}
                      style={{
                        color:
                          row.rank === 1
                            ? "var(--sk-acc)"
                            : row.rank <= 3 && row.rank > 0
                              ? "var(--sk-pri)"
                              : "var(--sk-dim)",
                      }}
                    >
                      {row.isDisqualified ? "DQ" : `#${row.rank}`}
                    </td>
                    <td className="py-2.5 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`font-bold ${isStage ? "text-lg" : "text-sm"}`}
                        >
                          {row.displayName}
                        </span>
                        {isMe && (
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase"
                            style={{
                              backgroundColor: "var(--sk-pri)",
                              color: "#ffffff",
                            }}
                          >
                            Kamu
                          </span>
                        )}
                        {isAdmin && row.isSuspicious && (
                          <span
                            title={row.suspiciousReason ?? "Skor dicurigai"}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: "var(--kr-error)",
                              color: "#ffffff",
                            }}
                          >
                            <AlertTriangle size={11} />
                            Flag
                          </span>
                        )}
                      </div>
                      {row.identifier && (
                        <div
                          className="text-xs"
                          style={{ color: "var(--sk-dim)" }}
                        >
                          {row.identifier}
                        </div>
                      )}
                    </td>
                    <td
                      className={`py-2.5 pr-2 text-right font-mono-typing font-bold tabular-nums ${isStage ? "text-2xl" : "text-base"}`}
                      style={{ color: "var(--sk-ink)" }}
                    >
                      {row.netWpm.toFixed(1)}
                    </td>
                    <td
                      className={`py-2.5 pr-2 text-right font-mono-typing tabular-nums ${isStage ? "text-lg" : "text-xs"}`}
                      style={{ color: "var(--sk-dim)" }}
                    >
                      {row.accuracy.toFixed(1)}%
                    </td>
                    {(isAdmin || isStage) && (
                      <td
                        className={`hidden py-2.5 pr-2 text-right font-mono-typing tabular-nums sm:table-cell ${isStage ? "text-lg" : "text-xs"}`}
                        style={{ color: "var(--sk-dim)" }}
                      >
                        {row.rawWpm.toFixed(1)}
                      </td>
                    )}
                    {(isAdmin || isStage) && (
                      <td
                        className="hidden py-2.5 pr-2 text-right font-mono-typing text-xs tabular-nums md:table-cell"
                        style={{ color: "var(--sk-dim)" }}
                      >
                        {row.attemptsCount}x
                      </td>
                    )}
                    {isAdmin && (
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {onDeleteAttempt && (
                            <button
                              type="button"
                              onClick={() => onDeleteAttempt(row.bestAttemptId)}
                              className="kr-btn-inline"
                              style={{ minHeight: 32, padding: "4px 8px" }}
                              title="Hapus skor terbaik ini"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                          {onToggleDisqualify && (
                            <button
                              type="button"
                              onClick={() =>
                                onToggleDisqualify(
                                  row.participantId,
                                  !row.isDisqualified
                                )
                              }
                              className="kr-btn-inline"
                              style={{
                                minHeight: 32,
                                padding: "4px 8px",
                                borderColor: row.isDisqualified
                                  ? "var(--kr-success)"
                                  : "var(--kr-error)",
                                color: row.isDisqualified
                                  ? "var(--kr-success)"
                                  : "var(--kr-error)",
                              }}
                              title={
                                row.isDisqualified
                                  ? "Aktifkan kembali peserta"
                                  : "Diskualifikasi peserta"
                              }
                            >
                              {row.isDisqualified ? (
                                <RotateCcw size={14} />
                              ) : (
                                <Ban size={14} />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
