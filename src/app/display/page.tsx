"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Clock, Users } from "lucide-react";
import { TopControls } from "@/components/shared/TopControls";
import { ArunikaBrand } from "@/components/shared/ArunikaBrand";
import {
  formatCountdownMs,
  languageLabel,
  type EventStateResponse,
  type LeaderboardPayloadDTO,
} from "@/components/shared/types";
import {
  SakugaStatus,
  type SakugaStatusMode,
} from "@/components/sakuga/SakugaControls";
import { fireSakugaMilestone } from "@/components/sakuga/loader";
import { LeaderboardPanel } from "@/components/leaderboard/LeaderboardPanel";

export default function ProjectorDisplayPage() {
  const [stateData, setStateData] = useState<EventStateResponse | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardPayloadDTO | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [joinUrl, setJoinUrl] = useState("");

  const clockOffsetRef = useRef<number>(0);
  const prevStatusRef = useRef<string | null>(null);

  useEffect(() => {
    setJoinUrl(window.location.origin);
  }, []);

  const fetchStage = useCallback(async () => {
    try {
      const [stRes, lbRes] = await Promise.all([
        fetch("/api/event/state", { cache: "no-store" }),
        fetch("/api/leaderboard?scope=public", { cache: "no-store" }),
      ]);
      if (!stRes.ok) throw new Error("Gagal memuat tampilan panggung.");
      const stJson: EventStateResponse = await stRes.json();
      clockOffsetRef.current = stJson.serverNow - Date.now();
      setStateData(stJson);

      if (lbRes.ok) {
        const lbJson: LeaderboardPayloadDTO = await lbRes.json();
        setLeaderboard(lbJson);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStage();
    const interval = window.setInterval(fetchStage, 2000);
    return () => window.clearInterval(interval);
  }, [fetchStage]);

  useEffect(() => {
    const ev = stateData?.event;
    if (!ev) return;

    if (prevStatusRef.current && prevStatusRef.current !== ev.status) {
      if (ev.status === "REVEALED") {
        fireSakugaMilestone("reveal");
      }
    }
    prevStatusRef.current = ev.status;

    const tick = () => {
      if (ev.status === "ACTIVE" && ev.endsAt) {
        const nowSynced = Date.now() + clockOffsetRef.current;
        setRemainingMs(
          Math.max(0, new Date(ev.endsAt).getTime() - nowSynced)
        );
      } else if (ev.status === "PAUSED") {
        setRemainingMs(ev.pausedRemainingMs ?? 0);
      } else if (ev.status === "LOBBY") {
        setRemainingMs(ev.eventDurationSec * 1000);
      } else {
        setRemainingMs(0);
      }
    };
    tick();
    const t = window.setInterval(tick, 250);
    return () => window.clearInterval(t);
  }, [stateData]);

  const ev = stateData?.event;
  const pillState: SakugaStatusMode =
    ev?.status === "REVEALED"
      ? "done"
      : ev?.status === "ENDED"
        ? "tool"
        : ev?.status === "PAUSED"
          ? "thinking"
          : ev?.status === "ACTIVE"
            ? ev.effectiveVisibility === "VISIBLE"
              ? "streaming"
              : "thinking"
            : "idle";

  const pillText = !ev
    ? "LOADING"
    : ev.status === "ACTIVE" && ev.effectiveVisibility !== "VISIBLE"
      ? `LIVE · ${ev.effectiveVisibility}`
      : ev.status;

  return (
    <div className="min-h-screen px-6 py-6 sm:px-10">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Stage Header */}
        <header className="kr-card flex flex-wrap items-center justify-between gap-6 p-6">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <ArunikaBrand size="lg" showAttribution />
              <SakugaStatus state={pillState} text={pillText} />
            </div>
            {ev && (
              <h1 className="mt-2 text-xl font-extrabold sm:text-2xl">
                {ev.title}
              </h1>
            )}
            {ev && (
              <div
                className="mt-2 flex flex-wrap items-center gap-4 text-sm font-semibold"
                style={{ color: "var(--sk-dim)" }}
              >
                <span>
                  {ev.testDurationSec}s · {languageLabel(ev.language)} · Min Akurasi{" "}
                  {ev.minAccuracy}%
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users size={15} />
                  {ev.totalParticipants} peserta
                </span>
                {joinUrl && (
                  <span className="font-mono-typing" style={{ color: "var(--sk-pri)" }}>
                    Join: {joinUrl}
                    {ev.requiresPin ? " (PIN aktif)" : ""}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col items-end gap-3">
            <div
              className="flex items-center gap-3 rounded-2xl border-4 px-6 py-3"
              style={{
                borderColor:
                  ev?.status === "ACTIVE" && remainingMs <= 60_000
                    ? "var(--kr-error)"
                    : "var(--sk-ink)",
                backgroundColor: "var(--kr-surface)",
              }}
            >
              <Clock size={30} style={{ color: "var(--sk-acc)" }} />
              <span className="font-mono-typing text-5xl font-bold tabular-nums sm:text-6xl">
                {formatCountdownMs(remainingMs)}
              </span>
            </div>
            <TopControls showArenaLink showAdminLink />
          </div>
        </header>

        {/* Stage Leaderboard */}
        <LeaderboardPanel
          data={leaderboard}
          loading={loading}
          error={error}
          mode="stage"
        />
      </div>
    </div>
  );
}
