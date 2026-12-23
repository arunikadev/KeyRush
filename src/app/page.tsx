"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Clock,
  KeyRound,
  LogOut,
  Play,
  Trophy,
  User,
} from "lucide-react";
import { TopControls } from "@/components/shared/TopControls";
import { ArunikaBrand } from "@/components/shared/ArunikaBrand";
import {
  formatCountdownMs,
  languageLabel,
  type EventStateResponse,
  type LeaderboardPayloadDTO,
  type SubmittedAttemptDTO,
} from "@/components/shared/types";
import {
  SakugaButton,
  SakugaInput,
  SakugaNotifyStack,
  SakugaOtp,
  SakugaStatus,
  SakugaTooltip,
  type SakugaNotifyHandle,
  type SakugaStatusMode,
} from "@/components/sakuga/SakugaControls";
import { fireSakugaMilestone } from "@/components/sakuga/loader";
import { SakugaModal } from "@/components/sakuga/SakugaModal";
import { LeaderboardPanel } from "@/components/leaderboard/LeaderboardPanel";
import {
  TypingEngine,
  type TypingCompletePayload,
} from "@/components/typing/TypingEngine";
import { ResultCard } from "@/components/typing/ResultCard";

const WARMUP_WORDS_ID = [
  "kecepatan", "ketepatan", "fokus", "irama", "jari", "papan", "ketik", "kompetisi",
  "waktu", "skor", "peringkat", "latihan", "konsisten", "energi", "strategi", "menang",
  "semangat", "tantangan", "detik", "menit", "kata", "kalimat", "akurasi", "juara",
  "mulai", "selesai", "siap", "cepat", "rapi", "lancar", "stabil", "tenang",
  "rekord", "terbaik", "arena", "panggung", "peserta", "kunci", "gerak", "tangkas",
];

function buildWarmupList(): string[] {
  const out: string[] = [];
  for (let i = 0; i < 120; i++) {
    out.push(WARMUP_WORDS_ID[(i * 7 + (i % 5) * 3) % WARMUP_WORDS_ID.length]);
  }
  return out;
}

function mapStatusPill(
  status: EventStateResponse["event"]["status"],
  vis: EventStateResponse["event"]["effectiveVisibility"]
): { state: SakugaStatusMode; text: string } {
  if (status === "LOBBY") return { state: "idle", text: "LOBBY" };
  if (status === "PAUSED") return { state: "thinking", text: "PAUSED" };
  if (status === "ENDED") return { state: "tool", text: "ENDED" };
  if (status === "REVEALED") return { state: "done", text: "REVEALED" };
  if (vis === "HIDDEN") return { state: "tool", text: "LIVE · HIDDEN" };
  if (vis === "FROZEN") return { state: "thinking", text: "LIVE · FROZEN" };
  return { state: "streaming", text: "LIVE" };
}

export default function ArenaPage() {
  const [stateData, setStateData] = useState<EventStateResponse | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardPayloadDTO | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Clock offset (serverNow - Date.now()) for accurate Hard Cutoff countdown
  const clockOffsetRef = useRef<number>(0);
  const [eventRemainingMs, setEventRemainingMs] = useState<number | null>(null);

  // Layout controls
  const [focusMode, setFocusMode] = useState(false);
  const [mobileTab, setMobileTab] = useState<"arena" | "leaderboard">("arena");
  const [historyOpen, setHistoryOpen] = useState(false);

  // Guest join form
  const [joinName, setJoinName] = useState("");
  const [joinIdentifier, setJoinIdentifier] = useState("");
  const [joinPin, setJoinPin] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  // Active typing attempt state
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [attemptWords, setAttemptWords] = useState<string[]>([]);
  const [attemptDuration, setAttemptDuration] = useState<number>(30);
  const [loadingAttempt, setLoadingAttempt] = useState(false);
  const [attemptError, setAttemptError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<SubmittedAttemptDTO | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Warmup state (during LOBBY)
  const [warmupActive, setWarmupActive] = useState(false);
  const [warmupSeed, setWarmupSeed] = useState(1);
  const [warmupSummary, setWarmupSummary] = useState<{
    wpm: number;
    acc: number;
  } | null>(null);

  // Modals & notifications
  const [cutoffModalOpen, setCutoffModalOpen] = useState(false);
  const notifyRef = useRef<SakugaNotifyHandle | null>(null);
  const prevStatusRef = useRef<string | null>(null);
  const prevVisRef = useRef<string | null>(null);
  const oneMinAlertFiredRef = useRef(false);

  const fetchAll = useCallback(async () => {
    try {
      const [stRes, lbRes] = await Promise.all([
        fetch("/api/event/state", { cache: "no-store" }),
        fetch("/api/leaderboard?scope=public", { cache: "no-store" }),
      ]);
      if (!stRes.ok) throw new Error("Gagal memuat status event.");
      const stJson: EventStateResponse = await stRes.json();
      clockOffsetRef.current = stJson.serverNow - Date.now();
      setStateData(stJson);

      if (lbRes.ok) {
        const lbJson: LeaderboardPayloadDTO = await lbRes.json();
        setLeaderboard(lbJson);
      }

      setFetchError(null);
    } catch (err) {
      setFetchError(
        err instanceof Error ? err.message : "Gagal terhubung ke server."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial fetch + adaptive polling (2s when tab visible)
  useEffect(() => {
    fetchAll();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchAll();
      }
    }, 2000);
    const onVisChange = () => {
      if (document.visibilityState === "visible") {
        fetchAll();
      }
    };
    document.addEventListener("visibilitychange", onVisChange);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisChange);
    };
  }, [fetchAll]);

  // Trigger Sakuga notifications & effects on live event/visibility transitions
  useEffect(() => {
    const ev = stateData?.event;
    if (!ev) return;

    if (prevStatusRef.current && prevStatusRef.current !== ev.status) {
      if (ev.status === "ACTIVE") {
        notifyRef.current?.push("Event dimulai! Gas kejar WPM!");
        setWarmupActive(false);
        setLastResult(null);
        oneMinAlertFiredRef.current = false;
      } else if (ev.status === "PAUSED") {
        notifyRef.current?.push("Event dijeda sementara oleh Admin");
      } else if (ev.status === "ENDED") {
        notifyRef.current?.push("Waktu habis! Menunggu Reveal");
      } else if (ev.status === "REVEALED") {
        notifyRef.current?.push("Leaderboard final dibuka!");
        fireSakugaMilestone("reveal");
      } else if (ev.status === "LOBBY") {
        setAttemptId(null);
        setAttemptWords([]);
        setLastResult(null);
      }
    }
    prevStatusRef.current = ev.status;

    if (
      prevVisRef.current &&
      prevVisRef.current !== ev.effectiveVisibility &&
      ev.status === "ACTIVE"
    ) {
      if (ev.effectiveVisibility === "FROZEN") {
        notifyRef.current?.push("Leaderboard dibekukan!");
        fireSakugaMilestone("freeze");
      } else if (ev.effectiveVisibility === "HIDDEN") {
        notifyRef.current?.push("Leaderboard disembunyikan!");
        fireSakugaMilestone("freeze");
      } else if (ev.effectiveVisibility === "VISIBLE") {
        notifyRef.current?.push("Leaderboard kembali terbuka");
      }
    }
    prevVisRef.current = ev.effectiveVisibility;
  }, [stateData]);

  // Smooth client-side countdown synced to server clock
  useEffect(() => {
    const ev = stateData?.event;
    if (!ev) return;

    const tick = () => {
      if (ev.status === "ACTIVE" && ev.endsAt) {
        const nowSynced = Date.now() + clockOffsetRef.current;
        const left = Math.max(0, new Date(ev.endsAt).getTime() - nowSynced);
        setEventRemainingMs(left);
        if (left > 0 && left <= 60_000 && !oneMinAlertFiredRef.current) {
          oneMinAlertFiredRef.current = true;
          notifyRef.current?.push("Sisa 1 menit terakhir!");
        }
      } else if (ev.status === "PAUSED") {
        setEventRemainingMs(ev.pausedRemainingMs ?? 0);
      } else if (ev.status === "LOBBY") {
        setEventRemainingMs(ev.eventDurationSec * 1000);
      } else {
        setEventRemainingMs(0);
      }
    };

    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [stateData]);

  const startCompetitiveAttempt = useCallback(async () => {
    setLoadingAttempt(true);
    setAttemptError(null);
    setLastResult(null);
    try {
      const res = await fetch("/api/attempts/start", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setAttemptError(json.error || "Tidak bisa memulai percobaan baru.");
        setAttemptId(null);
        setAttemptWords([]);
        return;
      }
      clockOffsetRef.current = json.serverNow - Date.now();
      setAttemptId(json.attemptId);
      setAttemptWords(json.words);
      setAttemptDuration(json.durationSec);
    } catch {
      setAttemptError("Koneksi terputus saat memulai percobaan.");
    } finally {
      setLoadingAttempt(false);
    }
  }, []);

  // Auto-start first attempt once participant is joined and event is ACTIVE
  useEffect(() => {
    const ev = stateData?.event;
    const p = stateData?.participant;
    if (
      ev?.status === "ACTIVE" &&
      p &&
      !p.isDisqualified &&
      !attemptId &&
      !lastResult &&
      !loadingAttempt &&
      !attemptError &&
      (eventRemainingMs === null || eventRemainingMs >= ev.testDurationSec * 1000)
    ) {
      startCompetitiveAttempt();
    }
  }, [
    stateData,
    attemptId,
    lastResult,
    loadingAttempt,
    attemptError,
    eventRemainingMs,
    startCompetitiveAttempt,
  ]);

  const handleJoin = async () => {
    setJoinError(null);
    setJoining(true);
    try {
      const res = await fetch("/api/participants/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: joinName,
          identifier: joinIdentifier,
          pinCode: joinPin,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setJoinError(json.error || "Gagal bergabung.");
        return;
      }
      notifyRef.current?.push(`Selamat datang, ${json.participant.displayName}!`);
      setAttemptError(null);
      await fetchAll();
    } catch {
      setJoinError("Gagal terhubung ke server.");
    } finally {
      setJoining(false);
    }
  };

  const handleLogoutParticipant = async () => {
    await fetch("/api/participants/logout", { method: "POST" });
    setAttemptId(null);
    setAttemptWords([]);
    setLastResult(null);
    setAttemptError(null);
    await fetchAll();
  };

  const handleAttemptComplete = useCallback(
    async (payload: TypingCompletePayload) => {
      if (payload.attemptId === "warmup") {
        const wordsTyped = payload.typedText.trim().split(/\s+/).filter(Boolean).length;
        const wpm = Math.round((wordsTyped / Math.max(1, stateData?.event.testDurationSec ?? 30)) * 60);
        const acc = Math.round(
          (payload.keystrokesCorrect / Math.max(1, payload.keystrokesTotal)) * 100
        );
        setWarmupSummary({ wpm, acc });
        return;
      }

      setSubmitting(true);
      setAttemptError(null);
      try {
        const res = await fetch("/api/attempts/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) {
          if (json.code === "EVENT_ENDED") {
            setCutoffModalOpen(true);
          } else {
            setAttemptError(json.error || "Percobaan tidak dapat disimpan.");
          }
          setAttemptId(null);
          await fetchAll();
          return;
        }
        setLastResult(json.attempt);
        setAttemptId(null);
        if (json.attempt.isNewPersonalBest) {
          notifyRef.current?.push(
            `New Personal Best: ${json.attempt.netWpm.toFixed(1)} WPM!`
          );
        }
        await fetchAll();
      } catch {
        setAttemptError("Gagal mengirim hasil ke server.");
      } finally {
        setSubmitting(false);
      }
    },
    [fetchAll, stateData?.event.testDurationSec]
  );

  const handleHardCutoff = useCallback(() => {
    setAttemptId(null);
    setCutoffModalOpen(true);
    fetchAll();
  }, [fetchAll]);

  const warmupWords = useMemo(() => {
    void warmupSeed;
    return buildWarmupList();
  }, [warmupSeed]);

  const ev = stateData?.event;
  const participant = stateData?.participant;
  const statusPill = ev
    ? mapStatusPill(ev.status, ev.effectiveVisibility)
    : { state: "idle" as SakugaStatusMode, text: "LOADING" };

  const canRetry = Boolean(
    ev &&
      ev.status === "ACTIVE" &&
      participant &&
      !participant.isDisqualified &&
      (eventRemainingMs === null || eventRemainingMs >= ev.testDurationSec * 1000) &&
      (ev.maxAttempts === null || participant.attemptsCount < ev.maxAttempts)
  );

  const retryDisabledReason = useMemo(() => {
    if (!ev || !participant) return null;
    if (participant.isDisqualified) return "Akun didiskualifikasi oleh Admin.";
    if (ev.status !== "ACTIVE") return "Event sudah tidak berlangsung.";
    if (ev.maxAttempts !== null && participant.attemptsCount >= ev.maxAttempts) {
      return `Batas maksimal ${ev.maxAttempts}x percobaan tercapai.`;
    }
    if (eventRemainingMs !== null && eventRemainingMs < ev.testDurationSec * 1000) {
      return "Sisa waktu event kurang dari durasi test (Hard Cutoff).";
    }
    return null;
  }, [ev, participant, eventRemainingMs]);

  return (
    <div className="min-h-screen pb-14">
      {/* Header */}
      <header
        className="sticky top-0 z-30 border-b-2 px-4 py-3 sm:px-6"
        style={{
          backgroundColor: "var(--kr-bg)",
          borderColor: "var(--kr-border-subtle)",
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <ArunikaBrand showAttribution />
            {ev && (
              <span
                className="hidden text-sm font-semibold sm:inline"
                style={{ color: "var(--sk-dim)" }}
              >
                / {ev.title}
              </span>
            )}
            <div style={{ transform: "scale(0.88)", transformOrigin: "left center" }}>
              <SakugaStatus state={statusPill.state} text={statusPill.text} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {ev && eventRemainingMs !== null && (
              <div
                className="flex items-center gap-2 rounded-xl border-2 px-3 py-1.5"
                style={{
                  borderColor:
                    ev.status === "ACTIVE" && eventRemainingMs <= 60_000
                      ? "var(--kr-error)"
                      : ev.status === "ACTIVE" && eventRemainingMs <= 120_000
                        ? "var(--kr-warning)"
                        : "var(--sk-ink)",
                  backgroundColor: "var(--sk-card)",
                }}
                title="Sisa waktu sesi event (sinkron dengan server)"
              >
                <Clock size={16} />
                <span className="font-mono-typing text-lg font-bold tabular-nums">
                  {formatCountdownMs(eventRemainingMs)}
                </span>
              </div>
            )}

            <TopControls
              focusMode={focusMode}
              onToggleFocusMode={() => setFocusMode((f) => !f)}
              showAdminLink
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {loading && !ev ? (
          <div className="kr-card p-8 text-center">
            <p className="text-sm font-semibold" style={{ color: "var(--sk-dim)" }}>
              Menghubungkan ke arena KeyRush...
            </p>
          </div>
        ) : fetchError ? (
          <div className="kr-card p-8 text-center">
            <p className="font-bold" style={{ color: "var(--kr-error)" }}>
              {fetchError}
            </p>
            <div className="mt-4">
              <SakugaButton onClick={fetchAll}>Coba Muat Ulang</SakugaButton>
            </div>
          </div>
        ) : ev ? (
          <>
            {/* Mobile view switcher when joined */}
            {participant && (
              <div className="mb-4 flex items-center justify-between gap-2 lg:hidden">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileTab("arena")}
                    className={`kr-btn-inline ${mobileTab === "arena" ? "kr-btn-accent" : ""}`}
                  >
                    Arena Ketik
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileTab("leaderboard")}
                    className={`kr-btn-inline ${mobileTab === "leaderboard" ? "kr-btn-accent" : ""}`}
                  >
                    Leaderboard
                  </button>
                </div>
              </div>
            )}

            <div
              className={`grid grid-cols-1 gap-6 ${
                focusMode
                  ? "lg:grid-cols-1"
                  : "lg:grid-cols-[minmax(0,1fr)_370px]"
              }`}
            >
              {/* LEFT / MAIN STAGE */}
              <section
                className={
                  participant && mobileTab === "leaderboard"
                    ? "hidden lg:block"
                    : "block"
                }
              >
                {/* Participant identity bar */}
                {participant && (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 px-4 py-2.5" style={{ borderColor: "var(--kr-border-subtle)", backgroundColor: "var(--sk-card)" }}>
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        <User size={15} style={{ color: "var(--sk-pri)" }} />
                        {participant.displayName}
                      </span>
                      {participant.identifier && (
                        <span className="text-xs" style={{ color: "var(--sk-dim)" }}>
                          ({participant.identifier})
                        </span>
                      )}
                      <span className="text-xs font-semibold" style={{ color: "var(--sk-dim)" }}>
                        Best:{" "}
                        <strong className="font-mono-typing" style={{ color: "var(--sk-ink)" }}>
                          {participant.personalBestWpm !== null
                            ? `${participant.personalBestWpm.toFixed(1)} WPM`
                            : "Belum ada"}
                        </strong>
                      </span>
                      <span className="text-xs font-semibold" style={{ color: "var(--sk-dim)" }}>
                        Percobaan:{" "}
                        <strong className="font-mono-typing" style={{ color: "var(--sk-ink)" }}>
                          {participant.attemptsCount}
                          {ev.maxAttempts !== null ? `/${ev.maxAttempts}` : "x"}
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="rounded-md px-2 py-1 font-mono-typing font-semibold" style={{ backgroundColor: "var(--kr-surface-2)" }}>
                        {ev.testDurationSec}s · {languageLabel(ev.language)} · min {ev.minAccuracy}%
                      </span>
                      <button
                        type="button"
                        onClick={handleLogoutParticipant}
                        className="kr-btn-inline"
                        style={{ minHeight: 32, padding: "4px 10px", fontSize: "0.75rem" }}
                        title="Keluar dan ganti nama peserta"
                      >
                        <LogOut size={13} />
                        <span>Ganti Nama</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* NOT JOINED YET: Guest Join Gate */}
                {!participant ? (
                  <div className="kr-card mx-auto max-w-xl p-6 sm:p-8">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h1 className="font-display text-3xl sm:text-4xl">
                          {ev.title}
                        </h1>
                        <p className="mt-2 text-sm" style={{ color: "var(--sk-dim)" }}>
                          Masukkan nama tampilan untuk masuk arena typing test live. Tidak perlu daftar akun.
                        </p>
                      </div>
                      <SakugaTooltip
                        text={`Aturan sesi: ${ev.testDurationSec} detik per test, akurasi minimal ${ev.minAccuracy}%, tie-breaker berdasarkan Net WPM, Akurasi, lalu Raw WPM.`}
                        label="Aturan sesi"
                      />
                    </div>

                    <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
                      <div className="kr-card-flat p-3">
                        <div className="text-[11px] font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                          Durasi Test
                        </div>
                        <div className="mt-0.5 font-mono-typing text-lg font-bold">
                          {ev.testDurationSec}s
                        </div>
                      </div>
                      <div className="kr-card-flat p-3">
                        <div className="text-[11px] font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                          Bahasa
                        </div>
                        <div className="mt-0.5 text-lg font-bold">
                          {languageLabel(ev.language)}
                        </div>
                      </div>
                      <div className="kr-card-flat p-3">
                        <div className="text-[11px] font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                          Min Akurasi
                        </div>
                        <div className="mt-0.5 font-mono-typing text-lg font-bold">
                          {ev.minAccuracy}%
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 space-y-4">
                      <div>
                        <label className="mb-1.5 block text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                          Nama Peserta (Wajib)
                        </label>
                        <SakugaInput
                          value={joinName}
                          onChange={setJoinName}
                          placeholder="Ketik nama kamu..."
                          label="Nama Peserta"
                          onEnter={handleJoin}
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                          NIM / Divisi / Tim (Opsional)
                        </label>
                        <SakugaInput
                          value={joinIdentifier}
                          onChange={setJoinIdentifier}
                          placeholder="Contoh: Teknik Informatika / Tim A"
                          label="Identitas Tambahan"
                          onEnter={handleJoin}
                        />
                      </div>

                      {ev.requiresPin && (
                        <div>
                          <label className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase" style={{ color: "var(--sk-acc)" }}>
                            <KeyRound size={14} />
                            Kode PIN Event (Wajib dari Admin)
                          </label>
                          <div className="flex flex-wrap items-center gap-4">
                            <SakugaOtp
                              onChange={setJoinPin}
                              onComplete={(code) => setJoinPin(code)}
                            />
                            <input
                              type="text"
                              value={joinPin}
                              onChange={(e) => setJoinPin(e.target.value)}
                              placeholder="Atau ketik PIN"
                              className="rounded-xl border-2 px-3 py-2 font-mono-typing text-sm"
                              style={{
                                borderColor: "var(--kr-border-subtle)",
                                backgroundColor: "var(--kr-surface)",
                                color: "var(--sk-ink)",
                                width: 150,
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {joinError && (
                        <p className="text-sm font-bold" style={{ color: "var(--kr-error)" }}>
                          {joinError}
                        </p>
                      )}

                      <div className="pt-2">
                        <SakugaButton
                          onClick={handleJoin}
                          disabled={joining || joinName.trim().length < 2}
                        >
                          {joining ? "Masuk..." : "Masuk Arena"}
                        </SakugaButton>
                      </div>
                    </div>
                  </div>
                ) : ev.status === "LOBBY" ? (
                  /* LOBBY STATE */
                  <div className="space-y-4">
                    <div className="kr-card p-6 sm:p-8">
                      <h1 className="font-display text-2xl sm:text-3xl">
                        RUANG TUNGGU (LOBBY)
                      </h1>
                      <p className="mt-2 text-sm" style={{ color: "var(--sk-dim)" }}>
                        Kamu sudah terdaftar sebagai{" "}
                        <strong style={{ color: "var(--sk-ink)" }}>
                          {participant.displayName}
                        </strong>
                        . Halaman ini akan otomatis beralih ke arena lomba begitu Admin menekan{" "}
                        <strong style={{ color: "var(--sk-ink)" }}>Start Event</strong>.
                      </p>

                      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="kr-card-flat p-3">
                          <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                            Total Sesi
                          </div>
                          <div className="mt-1 font-mono-typing text-xl font-bold">
                            {Math.round(ev.eventDurationSec / 60)} menit
                          </div>
                        </div>
                        <div className="kr-card-flat p-3">
                          <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                            Per Test
                          </div>
                          <div className="mt-1 font-mono-typing text-xl font-bold">
                            {ev.testDurationSec} detik
                          </div>
                        </div>
                        <div className="kr-card-flat p-3">
                          <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                            Mode Teks
                          </div>
                          <div className="mt-1 text-xl font-bold">
                            {ev.textMode} ({languageLabel(ev.language)})
                          </div>
                        </div>
                        <div className="kr-card-flat p-3">
                          <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                            Aturan Akhir
                          </div>
                          <div className="mt-1 text-xl font-bold">Hard Cutoff</div>
                        </div>
                      </div>

                      <div className="mt-6 flex flex-wrap items-center gap-3">
                        <SakugaButton
                          variant="secondary"
                          onClick={() => {
                            setWarmupActive((v) => !v);
                            setWarmupSummary(null);
                          }}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Play size={15} />
                            {warmupActive
                              ? "Tutup Latihan Warm-Up"
                              : "Coba Latihan Warm-Up (Tidak Masuk Skor)"}
                          </span>
                        </SakugaButton>
                      </div>
                    </div>

                    {warmupActive && (
                      <div className="space-y-3">
                        {warmupSummary && (
                          <div className="kr-card flex items-center justify-between px-5 py-3">
                            <span className="text-sm font-bold">
                              Hasil Warm-Up: {warmupSummary.wpm} WPM ({warmupSummary.acc}% akurasi)
                            </span>
                            <SakugaButton
                              variant="secondary"
                              onClick={() => {
                                setWarmupSummary(null);
                                setWarmupSeed((s) => s + 1);
                              }}
                            >
                              Ulang Warm-Up
                            </SakugaButton>
                          </div>
                        )}
                        <TypingEngine
                          mode="warmup"
                          words={warmupWords}
                          attemptId={`warmup-${warmupSeed}`}
                          durationSec={ev.testDurationSec}
                          eventRemainingMs={null}
                          onRequestNewAttempt={() => {
                            setWarmupSummary(null);
                            setWarmupSeed((s) => s + 1);
                          }}
                          onComplete={handleAttemptComplete}
                          onHardCutoff={() => {}}
                        />
                      </div>
                    )}
                  </div>
                ) : ev.status === "PAUSED" ? (
                  <div className="kr-card p-8 text-center">
                    <h2 className="font-display text-3xl">EVENT DIJEDA</h2>
                    <p className="mt-2 text-sm" style={{ color: "var(--sk-dim)" }}>
                      Admin sedang menjeda sementara timer sesi. Tunggu sampai event dilanjutkan kembali.
                    </p>
                  </div>
                ) : ev.status === "ENDED" ? (
                  <div className="kr-card p-8 text-center">
                    <h2 className="font-display text-3xl">WAKTU EVENT HABIS</h2>
                    <p className="mt-2 text-sm" style={{ color: "var(--sk-dim)" }}>
                      Semua percobaan baru telah ditutup (Hard Cutoff). Menunggu Admin mengumumkan hasil akhir.
                    </p>
                    {participant.personalBestWpm !== null && (
                      <div className="mt-5 inline-block rounded-xl border-2 px-6 py-4" style={{ borderColor: "var(--sk-pri)", backgroundColor: "var(--kr-surface)" }}>
                        <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                          Skor Terbaik Kamu
                        </div>
                        <div className="mt-1 font-mono-typing text-4xl font-bold" style={{ color: "var(--sk-acc)" }}>
                          {participant.personalBestWpm.toFixed(1)} WPM
                        </div>
                      </div>
                    )}
                  </div>
                ) : ev.status === "REVEALED" ? (
                  <div className="space-y-5">
                    <div className="kr-card flex flex-wrap items-center justify-between gap-4 p-6">
                      <div>
                        <h1 className="font-display text-3xl sm:text-4xl">
                          PENGUMUMAN PEMENANG
                        </h1>
                        <p className="mt-1 text-sm" style={{ color: "var(--sk-dim)" }}>
                          Kompetisi {ev.title} telah berakhir. Berikut klasemen resmi hasil validasi server.
                        </p>
                      </div>
                      <Trophy size={38} style={{ color: "var(--sk-acc)" }} />
                    </div>

                    <LeaderboardPanel
                      data={leaderboard}
                      mode="stage"
                      currentParticipantId={participant.id}
                    />
                  </div>
                ) : (
                  /* ACTIVE COMPETITIVE STATE */
                  <div className="space-y-4">
                    {attemptError && (
                      <div
                        className="rounded-xl border-2 px-4 py-3 text-sm font-bold"
                        style={{
                          borderColor: "var(--kr-error)",
                          backgroundColor: "var(--sk-card)",
                          color: "var(--kr-error)",
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span>{attemptError}</span>
                          {canRetry && (
                            <SakugaButton
                              variant="secondary"
                              onClick={startCompetitiveAttempt}
                            >
                              Coba Mulai Lagi
                            </SakugaButton>
                          )}
                        </div>
                      </div>
                    )}

                    {submitting ? (
                      <div className="kr-card p-10 text-center">
                        <p className="font-display text-xl">
                          Memvalidasi skor di server...
                        </p>
                        <p className="mt-1 text-xs" style={{ color: "var(--sk-dim)" }}>
                          Menghitung Net WPM, Raw WPM, Akurasi, dan menyimpan ke Neon Postgres.
                        </p>
                      </div>
                    ) : lastResult ? (
                      <ResultCard
                        result={lastResult}
                        myRank={leaderboard?.myRank ?? null}
                        visibility={ev.effectiveVisibility}
                        canRetry={canRetry}
                        retryDisabledReason={retryDisabledReason}
                        onRetry={startCompetitiveAttempt}
                      />
                    ) : (
                      <TypingEngine
                        mode="competitive"
                        words={attemptWords}
                        attemptId={attemptId}
                        durationSec={attemptDuration}
                        eventRemainingMs={eventRemainingMs}
                        disabledReason={
                          participant.isDisqualified
                            ? "Akun peserta Anda telah didiskualifikasi oleh Admin."
                            : ev.maxAttempts !== null &&
                                participant.attemptsCount >= ev.maxAttempts
                              ? `Batas maksimal percobaan (${ev.maxAttempts}x) telah tercapai.`
                              : null
                        }
                        loadingAttempt={loadingAttempt}
                        onRequestNewAttempt={startCompetitiveAttempt}
                        onComplete={handleAttemptComplete}
                        onHardCutoff={handleHardCutoff}
                      />
                    )}
                  </div>
                )}
              </section>

              {/* RIGHT SIDEBAR: Live Leaderboard & Personal History */}
              {!focusMode && ev.status !== "REVEALED" && (
                <aside
                  className={`space-y-4 ${
                    participant && mobileTab === "arena"
                      ? "hidden lg:block"
                      : "block"
                  }`}
                >
                  <LeaderboardPanel
                    data={leaderboard}
                    loading={loading}
                    mode="compact"
                    currentParticipantId={participant?.id ?? null}
                  />

                  {participant && participant.recentAttempts.length > 0 && (
                    <div className="kr-card p-4">
                      <button
                        type="button"
                        onClick={() => setHistoryOpen((o) => !o)}
                        className="flex w-full items-center justify-between text-left font-bold"
                        aria-expanded={historyOpen}
                      >
                        <span className="text-sm">
                          Riwayat Percobaan Saya ({participant.recentAttempts.length})
                        </span>
                        {historyOpen ? (
                          <ChevronUp size={16} />
                        ) : (
                          <ChevronDown size={16} />
                        )}
                      </button>

                      {historyOpen && (
                        <div className="mt-3 space-y-2 border-t pt-3" style={{ borderColor: "var(--kr-border-subtle)" }}>
                          {participant.recentAttempts.map((att, idx) => (
                            <div
                              key={att.id}
                              className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs"
                              style={{ backgroundColor: "var(--kr-surface)" }}
                            >
                              <span className="font-mono-typing font-bold">
                                #{participant.recentAttempts.length - idx} · {att.netWpm.toFixed(1)} WPM
                              </span>
                              <span
                                className="font-mono-typing"
                                style={{
                                  color: att.qualifiesForLeaderboard
                                    ? "var(--kr-success)"
                                    : "var(--kr-error)",
                                }}
                              >
                                {att.accuracy.toFixed(1)}%{" "}
                                {att.qualifiesForLeaderboard ? "Sah" : "Gugur"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </aside>
              )}
            </div>
          </>
        ) : null}
      </main>

      {/* Hard Cutoff Modal */}
      <SakugaModal
        open={cutoffModalOpen}
        title="WAKTU HABIS (HARD CUTOFF)"
        subtitle="Timer event telah mencapai 00:00."
        vfxKind="cutoff"
        onClose={() => setCutoffModalOpen(false)}
      >
        <p className="text-sm" style={{ color: "var(--sk-dim)" }}>
          Percobaan yang belum selesai tepat saat waktu berakhir otomatis dibatalkan. Skor terbaikmu sebelumnya tetap aman di server. Tunggu Admin mengumumkan hasil akhir.
        </p>
        <div className="mt-5 flex justify-end">
          <SakugaButton onClick={() => setCutoffModalOpen(false)}>
            Mengerti
          </SakugaButton>
        </div>
      </SakugaModal>

      <SakugaNotifyStack ref={notifyRef} />
    </div>
  );
}
