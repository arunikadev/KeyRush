"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Clock,
  Command,
  Download,
  LogOut,
  Pause,
  Play,
  Plus,
  Save,
  Shield,
  Trophy,
} from "lucide-react";
import { TopControls } from "@/components/shared/TopControls";
import { ArunikaBrand } from "@/components/shared/ArunikaBrand";
import {
  formatCountdownMs,
  type AdminEventInfo,
  type LeaderboardPayloadDTO,
} from "@/components/shared/types";
import {
  SakugaButton,
  SakugaCopy,
  SakugaHoldButton,
  SakugaInput,
  SakugaNotifyStack,
  SakugaSegmented,
  SakugaSelect,
  SakugaSlider,
  SakugaStatus,
  SakugaStepper,
  SakugaToggle,
  type SakugaNotifyHandle,
  type SakugaStatusMode,
} from "@/components/sakuga/SakugaControls";
import { fireSakugaMilestone } from "@/components/sakuga/loader";
import { SakugaModal } from "@/components/sakuga/SakugaModal";
import { LeaderboardPanel } from "@/components/leaderboard/LeaderboardPanel";
import type {
  AutoHideTargetMode,
  LanguageCode,
  LeaderboardMode,
  TextMode,
} from "@/db/schema";

interface QuickCommandItem {
  id: string;
  label: string;
  hint: string;
  run: () => void;
}

export default function AdminDashboardPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [eventData, setEventData] = useState<AdminEventInfo | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardPayloadDTO | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  // Synced timer
  const clockOffsetRef = useRef<number>(0);
  const [remainingMs, setRemainingMs] = useState<number>(0);

  // Editable config form state
  const [title, setTitle] = useState("KeyRush Live Arena");
  const [pinCode, setPinCode] = useState("");
  const [eventDurationMin, setEventDurationMin] = useState(10);
  const [testDurationSec, setTestDurationSec] = useState(30);
  const [language, setLanguage] = useState<LanguageCode>("id");
  const [textMode, setTextMode] = useState<TextMode>("WORDS");
  const [customText, setCustomText] = useState("");
  const [includePunctuation, setIncludePunctuation] = useState(false);
  const [includeNumbers, setIncludeNumbers] = useState(false);
  const [sameSeedForAll, setSameSeedForAll] = useState(true);
  const [minAccuracy, setMinAccuracy] = useState(80);
  const [maxAttemptsInput, setMaxAttemptsInput] = useState("0");
  const [formInitializedForId, setFormInitializedForId] = useState<
    string | null
  >(null);

  // Command palette (Ctrl+K)
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  const notifyRef = useRef<SakugaNotifyHandle | null>(null);
  const [originUrl, setOriginUrl] = useState("");
  const mutationSeqRef = useRef(0);
  const inFlightMutationsRef = useRef(0);

  useEffect(() => {
    setOriginUrl(window.location.origin);
  }, []);

  const checkSession = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/session", { cache: "no-store" });
      const json = await res.json();
      setAuthenticated(Boolean(json.authenticated));
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const fetchAdminData = useCallback(async () => {
    const seqAtStart = mutationSeqRef.current;
    try {
      const [evRes, lbRes] = await Promise.all([
        fetch("/api/admin/event", { cache: "no-store" }),
        fetch("/api/leaderboard?scope=admin", { cache: "no-store" }),
      ]);
      if (evRes.status === 401) {
        setAuthenticated(false);
        return;
      }
      if (!evRes.ok) throw new Error("Gagal memuat data event admin.");
      const evJson = await evRes.json();
      clockOffsetRef.current = evJson.serverNow - Date.now();
      const ev: AdminEventInfo = evJson.event;

      // Ignore stale poll snapshots if an admin mutation started/ran while this poll was in flight
      const isFresh =
        mutationSeqRef.current === seqAtStart &&
        inFlightMutationsRef.current === 0;

      if (isFresh) {
        setEventData(ev);
      }

      // Hydrate editable form once per event session
      if (formInitializedForId !== ev.id) {
        setTitle(ev.title);
        setPinCode(ev.pinCode ?? "");
        setEventDurationMin(Math.max(1, Math.round(ev.eventDurationSec / 60)));
        setTestDurationSec(ev.testDurationSec);
        setLanguage(ev.language);
        setTextMode(ev.textMode);
        setCustomText(ev.customText ?? "");
        setIncludePunctuation(ev.includePunctuation);
        setIncludeNumbers(ev.includeNumbers);
        setSameSeedForAll(ev.sameSeedForAll);
        setMinAccuracy(ev.minAccuracy);
        setMaxAttemptsInput(ev.maxAttempts === null ? "0" : String(ev.maxAttempts));
        setFormInitializedForId(ev.id);
      }

      if (lbRes.ok && isFresh) {
        const lbJson: LeaderboardPayloadDTO = await lbRes.json();
        setLeaderboard(lbJson);
      }
      setActionError(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal sinkronisasi data Admin."
      );
    } finally {
      setLoading(false);
    }
  }, [formInitializedForId]);

  useEffect(() => {
    if (!authenticated) return;
    setLoading(true);
    fetchAdminData();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchAdminData();
      }
    }, 2000);
    return () => window.clearInterval(interval);
  }, [authenticated, fetchAdminData]);

  // Live countdown tick
  useEffect(() => {
    if (!eventData) return;
    const tick = () => {
      if (eventData.status === "ACTIVE" && eventData.endsAt) {
        const nowSynced = Date.now() + clockOffsetRef.current;
        setRemainingMs(
          Math.max(0, new Date(eventData.endsAt).getTime() - nowSynced)
        );
      } else if (eventData.status === "PAUSED") {
        setRemainingMs(eventData.pausedRemainingMs ?? 0);
      } else if (eventData.status === "LOBBY") {
        setRemainingMs(eventData.eventDurationSec * 1000);
      } else {
        setRemainingMs(0);
      }
    };
    tick();
    const t = window.setInterval(tick, 250);
    return () => window.clearInterval(t);
  }, [eventData]);

  // Ctrl+K shortcut for Command Palette
  useEffect(() => {
    if (!authenticated) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdQuery("");
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [authenticated]);

  const handleLogin = async () => {
    setLoginError(null);
    setLoggingIn(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setLoginError(json.error || "Login gagal.");
        return;
      }
      setPassword("");
      setAuthenticated(true);
    } catch {
      setLoginError("Gagal menghubungi server.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthenticated(false);
    setEventData(null);
    setFormInitializedForId(null);
  };

  const sendControl = useCallback(
    async (
      action:
        | "START"
        | "PAUSE"
        | "RESUME"
        | "EXTEND"
        | "END"
        | "REVEAL"
        | "RESET_NEW_SESSION",
      deltaSec?: number
    ) => {
      setActionError(null);
      const mySeq = ++mutationSeqRef.current;
      inFlightMutationsRef.current += 1;
      try {
        const res = await fetch("/api/admin/event/control", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, deltaSec }),
        });
        const json = await res.json();
        if (!res.ok) {
          setActionError(json.error || "Gagal menjalankan aksi kontrol.");
          return;
        }
        clockOffsetRef.current = json.serverNow - Date.now();
        if (mySeq === mutationSeqRef.current) {
          setEventData(json.event);
        }
        if (action === "RESET_NEW_SESSION") {
          setFormInitializedForId(null);
          notifyRef.current?.push("Sesi baru siap di LOBBY!");
        } else if (action === "START") {
          notifyRef.current?.push("Event dimulai!");
        } else if (action === "REVEAL") {
          notifyRef.current?.push("Leaderboard final dibuka!");
          fireSakugaMilestone("reveal");
        } else if (action === "EXTEND") {
          notifyRef.current?.push(`Waktu ditambah +${Math.round((deltaSec ?? 60) / 60)} menit`);
        } else if (action === "END") {
          notifyRef.current?.push("Event diakhiri (Hard Cutoff)");
        } else {
          notifyRef.current?.push(`Status: ${json.event.status}`);
        }
      } catch {
        setActionError("Gagal mengirim perintah kontrol ke server.");
      } finally {
        inFlightMutationsRef.current = Math.max(
          0,
          inFlightMutationsRef.current - 1
        );
      }
    },
    []
  );

  const updateVisibility = useCallback(
    async (patch: {
      leaderboardMode?: LeaderboardMode;
      autoHideEnabled?: boolean;
      autoHideMinutes?: number;
      autoHideTargetMode?: AutoHideTargetMode;
    }) => {
      setActionError(null);
      const mySeq = ++mutationSeqRef.current;
      inFlightMutationsRef.current += 1;

      // Apply optimistic update immediately so controls never snap back during Neon round-trip
      setEventData((prev) => {
        if (!prev) return prev;
        const nextMode = patch.leaderboardMode ?? prev.leaderboardMode;
        return {
          ...prev,
          leaderboardMode: nextMode,
          autoHideEnabled: patch.autoHideEnabled ?? prev.autoHideEnabled,
          autoHideMinutes: patch.autoHideMinutes ?? prev.autoHideMinutes,
          autoHideTargetMode:
            patch.autoHideTargetMode ?? prev.autoHideTargetMode,
          effectiveVisibility:
            patch.leaderboardMode !== undefined
              ? nextMode
              : prev.effectiveVisibility,
        };
      });

      if (patch.leaderboardMode !== undefined) {
        const mode = patch.leaderboardMode;
        setLeaderboard((prev) =>
          prev ? { ...prev, userEffectiveVisibility: mode } : prev
        );
        if (mode === "FROZEN") {
          notifyRef.current?.push("Leaderboard di-FREEZE untuk user!");
          fireSakugaMilestone("freeze");
        } else if (mode === "HIDDEN") {
          notifyRef.current?.push("Leaderboard di-HIDE untuk user!");
          fireSakugaMilestone("freeze");
        } else {
          notifyRef.current?.push("Leaderboard tampil LIVE untuk user");
        }
      } else if (patch.autoHideTargetMode !== undefined) {
        notifyRef.current?.push(
          patch.autoHideTargetMode === "FROZEN"
            ? "Mode otomatis: Auto Freeze"
            : "Mode otomatis: Auto Hide"
        );
      } else if (patch.autoHideEnabled !== undefined) {
        notifyRef.current?.push(
          patch.autoHideEnabled
            ? "Auto-Freeze/Hide diaktifkan"
            : "Auto-Freeze/Hide dimatikan"
        );
      }

      let shouldRefetch = false;
      try {
        const res = await fetch("/api/admin/leaderboard/visibility", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const json = await res.json();
        if (!res.ok) {
          setActionError(json.error || "Gagal memperbarui visibilitas.");
          shouldRefetch = true;
          return;
        }
        if (mySeq === mutationSeqRef.current) {
          setEventData((prev) =>
            prev
              ? {
                  ...prev,
                  leaderboardMode: json.leaderboardMode,
                  frozenAt: json.frozenAt,
                  autoHideEnabled: json.autoHideEnabled,
                  autoHideMinutes: json.autoHideMinutes,
                  autoHideTargetMode: json.autoHideTargetMode,
                  effectiveVisibility: json.effectiveVisibility,
                  effectiveFrozenAt: json.effectiveFrozenAt,
                  triggeredByAuto: json.triggeredByAuto,
                }
              : prev
          );
          setLeaderboard((prev) =>
            prev
              ? {
                  ...prev,
                  userEffectiveVisibility: json.effectiveVisibility,
                  frozenAt: json.effectiveFrozenAt,
                  triggeredByAuto: json.triggeredByAuto,
                }
              : prev
          );
        }
      } catch {
        setActionError("Gagal mengubah visibilitas leaderboard.");
        shouldRefetch = true;
      } finally {
        inFlightMutationsRef.current = Math.max(
          0,
          inFlightMutationsRef.current - 1
        );
      }
      if (shouldRefetch) {
        await fetchAdminData();
      }
    },
    [fetchAdminData]
  );

  const saveConfig = async () => {
    setSavingConfig(true);
    setActionError(null);
    const mySeq = ++mutationSeqRef.current;
    inFlightMutationsRef.current += 1;
    try {
      const parsedMax = Number(maxAttemptsInput);
      const res = await fetch("/api/admin/event", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          pinCode: pinCode.trim() ? pinCode.trim() : null,
          eventDurationSec: Math.max(1, eventDurationMin) * 60,
          testDurationSec,
          language,
          textMode,
          customText: customText.trim() ? customText : null,
          includePunctuation,
          includeNumbers,
          sameSeedForAll,
          minAccuracy,
          maxAttempts:
            Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setActionError(json.error || "Gagal menyimpan konfigurasi.");
        return;
      }
      if (mySeq === mutationSeqRef.current) {
        setEventData(json.event);
      }
      notifyRef.current?.push("Konfigurasi event tersimpan!");
    } catch {
      setActionError("Gagal menghubungi server saat menyimpan konfigurasi.");
    } finally {
      inFlightMutationsRef.current = Math.max(
        0,
        inFlightMutationsRef.current - 1
      );
      setSavingConfig(false);
    }
  };

  const handleDeleteAttempt = async (attemptId: string) => {
    const res = await fetch(`/api/admin/attempts/${attemptId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      notifyRef.current?.push("Skor dihapus dari klasemen");
      await fetchAdminData();
    }
  };

  const handleToggleDisqualify = async (
    participantId: string,
    nextVal: boolean
  ) => {
    const res = await fetch(`/api/admin/participants/${participantId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDisqualified: nextVal }),
    });
    if (res.ok) {
      notifyRef.current?.push(
        nextVal ? "Peserta didiskualifikasi" : "Peserta dipulihkan"
      );
      await fetchAdminData();
    }
  };

  const quickCommands: QuickCommandItem[] = [
    {
      id: "start",
      label: "Start Event",
      hint: "Mulai timer sesi sekarang",
      run: () => sendControl("START"),
    },
    {
      id: "pause",
      label: eventData?.status === "PAUSED" ? "Resume Event" : "Pause Event",
      hint: "Jeda atau lanjutkan sesi",
      run: () =>
        sendControl(eventData?.status === "PAUSED" ? "RESUME" : "PAUSE"),
    },
    {
      id: "ext1",
      label: "Tambah Waktu +1 Menit",
      hint: "Perpanjang timer 60 detik",
      run: () => sendControl("EXTEND", 60),
    },
    {
      id: "ext5",
      label: "Tambah Waktu +5 Menit",
      hint: "Perpanjang timer 300 detik",
      run: () => sendControl("EXTEND", 300),
    },
    {
      id: "vis-visible",
      label: "Leaderboard: Visible (Live)",
      hint: "Tampilkan ranking live ke user",
      run: () => updateVisibility({ leaderboardMode: "VISIBLE" }),
    },
    {
      id: "vis-frozen",
      label: "Leaderboard: Freeze (ICPC)",
      hint: "Bekukan klasemen user saat ini",
      run: () => updateVisibility({ leaderboardMode: "FROZEN" }),
    },
    {
      id: "vis-hidden",
      label: "Leaderboard: Full Hide",
      hint: "Sembunyikan total dari layar user",
      run: () => updateVisibility({ leaderboardMode: "HIDDEN" }),
    },
    {
      id: "reveal",
      label: "Reveal Final Leaderboard",
      hint: "Buka podium & hasil akhir",
      run: () => sendControl("REVEAL"),
    },
    {
      id: "export",
      label: "Export Leaderboard CSV",
      hint: "Unduh file CSV klasemen",
      run: () => {
        window.location.href = "/api/admin/export";
      },
    },
    {
      id: "display",
      label: "Buka Mode Proyektor (/display)",
      hint: "Tampilan panggung layar lebar",
      run: () => {
        window.open("/display", "_blank", "noopener,noreferrer");
      },
    },
  ];

  const filteredCommands = quickCommands.filter((c) =>
    `${c.label} ${c.hint}`.toLowerCase().includes(cmdQuery.trim().toLowerCase())
  );

  const statusPillMode: SakugaStatusMode =
    eventData?.status === "ACTIVE"
      ? "streaming"
      : eventData?.status === "PAUSED"
        ? "thinking"
        : eventData?.status === "ENDED"
          ? "tool"
          : eventData?.status === "REVEALED"
            ? "done"
            : "idle";

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="kr-card p-6 text-sm font-semibold">
          Memeriksa sesi Admin...
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4">
        <div className="mb-6 flex w-full max-w-md items-center justify-between">
          <ArunikaBrand badge="ADMIN" showAttribution />
          <TopControls showArenaLink />
        </div>

        <div className="kr-card w-full max-w-md p-6 sm:p-8">
          <div className="flex items-center gap-2.5">
            <Shield size={22} style={{ color: "var(--sk-pri)" }} />
            <h1 className="font-display text-2xl">ADMIN LOGIN</h1>
          </div>
          <p className="mt-2 text-sm" style={{ color: "var(--sk-dim)" }}>
            Masukkan password Admin untuk mengatur sesi lomba, konfigurasi test, dan kontrol leaderboard.
          </p>

          <div className="mt-5 space-y-4">
            <SakugaInput
              value={password}
              onChange={setPassword}
              type="password"
              placeholder="Password Admin..."
              label="Password Admin"
              onEnter={handleLogin}
            />
            {loginError && (
              <p className="text-sm font-bold" style={{ color: "var(--kr-error)" }}>
                {loginError}
              </p>
            )}
            <SakugaButton onClick={handleLogin} disabled={loggingIn || !password}>
              {loggingIn ? "Memeriksa..." : "Masuk Command Center"}
            </SakugaButton>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-14">
      {/* Top Navbar */}
      <header
        className="sticky top-0 z-30 border-b-2 px-4 py-3 sm:px-6"
        style={{
          backgroundColor: "var(--kr-bg)",
          borderColor: "var(--kr-border-subtle)",
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ArunikaBrand badge="ADMIN" showAttribution />
            {eventData && (
              <div style={{ transform: "scale(0.86)", transformOrigin: "left center" }}>
                <SakugaStatus state={statusPillMode} text={eventData.status} />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCmdQuery("");
                setCmdOpen(true);
              }}
              className="kr-btn-inline"
              title="Buka Command Palette Admin (Ctrl+K)"
            >
              <Command size={15} />
              <span>Ctrl+K</span>
            </button>
            <TopControls showArenaLink showDisplayLink />
            <button
              type="button"
              onClick={handleLogout}
              className="kr-btn-inline"
              title="Keluar dari sesi Admin"
            >
              <LogOut size={15} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6">
        {actionError && (
          <div
            className="rounded-xl border-2 px-4 py-3 text-sm font-bold"
            style={{
              borderColor: "var(--kr-error)",
              backgroundColor: "var(--sk-card)",
              color: "var(--kr-error)",
            }}
          >
            {actionError}
          </div>
        )}

        {/* STICKY LIVE SESSION CONTROL STRIP */}
        {eventData && (
          <section className="kr-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <div
                  className="flex items-center gap-2.5 rounded-xl border-2 px-4 py-2"
                  style={{
                    borderColor: "var(--sk-ink)",
                    backgroundColor: "var(--kr-surface)",
                  }}
                >
                  <Clock size={22} style={{ color: "var(--sk-acc)" }} />
                  <span className="font-mono-typing text-3xl font-bold tabular-nums">
                    {formatCountdownMs(remainingMs)}
                  </span>
                </div>

                <div>
                  <h1 className="font-display text-xl sm:text-2xl">
                    {eventData.title}
                  </h1>
                  <p className="text-xs" style={{ color: "var(--sk-dim)" }}>
                    Test {eventData.testDurationSec}s · Bahasa{" "}
                    {eventData.language.toUpperCase()} · Min Akurasi{" "}
                    {eventData.minAccuracy}% · Hard Cutoff
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {(eventData.status === "LOBBY" ||
                  eventData.status === "ENDED" ||
                  eventData.status === "REVEALED") && (
                  <SakugaButton onClick={() => sendControl("START")}>
                    <span className="inline-flex items-center gap-1.5">
                      <Play size={15} />
                      Start Event
                    </span>
                  </SakugaButton>
                )}

                {eventData.status === "ACTIVE" && (
                  <SakugaButton
                    variant="secondary"
                    onClick={() => sendControl("PAUSE")}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Pause size={15} />
                      Pause
                    </span>
                  </SakugaButton>
                )}

                {eventData.status === "PAUSED" && (
                  <SakugaButton onClick={() => sendControl("RESUME")}>
                    <span className="inline-flex items-center gap-1.5">
                      <Play size={15} />
                      Resume
                    </span>
                  </SakugaButton>
                )}

                <button
                  type="button"
                  onClick={() => sendControl("EXTEND", 60)}
                  className="kr-btn-inline"
                >
                  <Plus size={14} /> 1m
                </button>
                <button
                  type="button"
                  onClick={() => sendControl("EXTEND", 300)}
                  className="kr-btn-inline"
                >
                  <Plus size={14} /> 5m
                </button>

                {(eventData.status === "ACTIVE" ||
                  eventData.status === "PAUSED") && (
                  <SakugaHoldButton
                    label="Tahan: Akhiri"
                    doneLabel="Berakhir!"
                    onConfirm={() => sendControl("END")}
                  />
                )}

                {(eventData.status === "ENDED" ||
                  eventData.status === "ACTIVE") && (
                  <SakugaButton onClick={() => sendControl("REVEAL")}>
                    <span className="inline-flex items-center gap-1.5">
                      <Trophy size={15} />
                      Reveal Final
                    </span>
                  </SakugaButton>
                )}
              </div>
            </div>
          </section>
        )}

        {/* MAIN 2-COLUMN COMMAND CENTER */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[440px_minmax(0,1fr)]">
          {/* LEFT: Visibility + Test Configuration */}
          <div className="space-y-6">
            {/* Leaderboard Visibility Control */}
            {eventData && (
              <section className="kr-card space-y-4 p-5">
                <div>
                  <h2 className="font-display text-lg">
                    KONTROL VISIBILITAS LEADERBOARD
                  </h2>
                  <p className="text-xs" style={{ color: "var(--sk-dim)" }}>
                    Sembunyikan atau bekukan papan peringkat di sisi user agar menegangkan di menit akhir. Admin tetap melihat klasemen asli.
                  </p>
                </div>

                <div className="pt-1">
                  <SakugaSegmented
                    options={[
                      { value: "VISIBLE", label: "Visible" },
                      { value: "FROZEN", label: "Freeze" },
                      { value: "HIDDEN", label: "Hide" },
                    ]}
                    value={eventData.leaderboardMode}
                    onChange={(val) =>
                      updateVisibility({
                        leaderboardMode: val as LeaderboardMode,
                      })
                    }
                  />
                </div>

                <div
                  className="space-y-3 rounded-xl border-2 p-4"
                  style={{
                    borderColor: "var(--kr-border-subtle)",
                    backgroundColor: "var(--kr-surface)",
                  }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold">
                        Auto-Freeze / Auto-Hide Menit Akhir
                      </div>
                      <div className="text-xs" style={{ color: "var(--sk-dim)" }}>
                        Aktif otomatis saat sisa waktu masuk batas ini
                      </div>
                    </div>
                    <SakugaToggle
                      checked={eventData.autoHideEnabled}
                      onChange={(checked) =>
                        updateVisibility({ autoHideEnabled: checked })
                      }
                      label="Auto hide leaderboard"
                    />
                  </div>

                  {eventData.autoHideEnabled && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold">Sisa menit:</span>
                        <SakugaStepper
                          min={1}
                          max={30}
                          value={eventData.autoHideMinutes}
                          onChange={(mins) =>
                            updateVisibility({ autoHideMinutes: mins })
                          }
                        />
                      </div>

                      <SakugaSegmented
                        options={[
                          { value: "FROZEN", label: "Auto Freeze" },
                          { value: "HIDDEN", label: "Auto Hide" },
                        ]}
                        value={eventData.autoHideTargetMode}
                        onChange={(val) =>
                          updateVisibility({
                            autoHideTargetMode: val as AutoHideTargetMode,
                          })
                        }
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-2 border-t pt-4" style={{ borderColor: "var(--kr-border-subtle)" }}>
                  <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                    Bagikan Link Arena ke Peserta
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {originUrl && <SakugaCopy value={originUrl} />}
                    {eventData.pinCode && (
                      <SakugaCopy value={`PIN: ${eventData.pinCode}`} />
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Event & Typing Test Configuration */}
            <section className="kr-card space-y-4 p-5">
              <div>
                <h2 className="font-display text-lg">
                  KONFIGURASI EVENT & TYPING TEST
                </h2>
                <p className="text-xs" style={{ color: "var(--sk-dim)" }}>
                  Ubah durasi, bahasa, mode kata, akurasi minimum, lalu klik Simpan.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                    Judul Event
                  </label>
                  <SakugaInput
                    value={title}
                    onChange={setTitle}
                    placeholder="KeyRush Championship"
                    label="Judul Event"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                      Durasi Sesi (Menit)
                    </label>
                    <SakugaStepper
                      min={1}
                      max={120}
                      value={eventDurationMin}
                      onChange={setEventDurationMin}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                      PIN Opsional (4-6 Angka)
                    </label>
                    <SakugaInput
                      value={pinCode}
                      onChange={setPinCode}
                      placeholder="Kosong = bebas masuk"
                      label="PIN Event"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                    Durasi Per Test (Detik)
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <SakugaSegmented
                      options={[
                        { value: "15", label: "15s" },
                        { value: "30", label: "30s" },
                        { value: "60", label: "60s" },
                        { value: "120", label: "120s" },
                      ]}
                      value={
                        [15, 30, 60, 120].includes(testDurationSec)
                          ? String(testDurationSec)
                          : "30"
                      }
                      onChange={(v) => setTestDurationSec(Number(v))}
                    />
                    <input
                      type="number"
                      min={5}
                      max={300}
                      value={testDurationSec}
                      onChange={(e) =>
                        setTestDurationSec(
                          Math.max(5, Math.min(300, Number(e.target.value) || 30))
                        )
                      }
                      aria-label="Custom durasi test detik"
                      className="w-20 rounded-xl border-2 px-2.5 py-2 font-mono-typing text-sm font-bold"
                      style={{
                        borderColor: "var(--sk-ink)",
                        backgroundColor: "var(--kr-surface)",
                        color: "var(--sk-ink)",
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                      Bahasa
                    </label>
                    <SakugaSelect
                      value={language}
                      onChange={(val) => setLanguage(val as LanguageCode)}
                      options={[
                        { value: "id", label: "Indonesia (1k)" },
                        { value: "en", label: "English (1k)" },
                        { value: "code", label: "Code (JS)" },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                      Batas Percobaan (0 = Bebas)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={maxAttemptsInput}
                      onChange={(e) => setMaxAttemptsInput(e.target.value)}
                      className="w-full rounded-xl border-2 px-3 py-2.5 font-mono-typing text-sm font-bold"
                      style={{
                        borderColor: "var(--sk-ink)",
                        backgroundColor: "var(--kr-surface)",
                        color: "var(--sk-ink)",
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                    Mode Teks
                  </label>
                  <SakugaSegmented
                    options={[
                      { value: "WORDS", label: "Words" },
                      { value: "QUOTE", label: "Quote" },
                      { value: "CUSTOM", label: "Custom" },
                    ]}
                    value={textMode}
                    onChange={(v) => setTextMode(v as TextMode)}
                  />
                </div>

                {textMode === "CUSTOM" && (
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                      Teks Custom dari Admin
                    </label>
                    <textarea
                      rows={4}
                      value={customText}
                      onChange={(e) => setCustomText(e.target.value)}
                      placeholder="Tempel paragraf custom untuk semua peserta di sini..."
                      className="w-full rounded-xl border-2 p-3 font-mono-typing text-sm"
                      style={{
                        borderColor: "var(--sk-ink)",
                        backgroundColor: "var(--kr-surface)",
                        color: "var(--sk-ink)",
                      }}
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
                    <span>Minimum Akurasi Sah</span>
                    <span className="font-mono-typing text-sm" style={{ color: "var(--sk-ink)" }}>
                      {minAccuracy}%
                    </span>
                  </label>
                  <SakugaSlider
                    min={0}
                    max={100}
                    value={minAccuracy}
                    unit="%"
                    label="Minimum Akurasi"
                    onChange={setMinAccuracy}
                  />
                </div>

                <div className="space-y-3 rounded-xl border-2 p-3.5" style={{ borderColor: "var(--kr-border-subtle)", backgroundColor: "var(--kr-surface)" }}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">
                      Tanda Baca (Punctuation)
                    </span>
                    <SakugaToggle
                      checked={includePunctuation}
                      onChange={setIncludePunctuation}
                      label="Tanda baca"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">Angka (Numbers)</span>
                    <SakugaToggle
                      checked={includeNumbers}
                      onChange={setIncludeNumbers}
                      label="Angka"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">
                      Susunan Kata Seragam (Same Seed)
                    </span>
                    <SakugaToggle
                      checked={sameSeedForAll}
                      onChange={setSameSeedForAll}
                      label="Susunan kata seragam"
                    />
                  </div>
                </div>

                <div className="pt-1">
                  <SakugaButton onClick={saveConfig} disabled={savingConfig}>
                    <span className="inline-flex items-center gap-1.5">
                      <Save size={15} />
                      {savingConfig ? "Menyimpan..." : "Simpan Konfigurasi"}
                    </span>
                  </SakugaButton>
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT: Live Admin Leaderboard + Export & Reset */}
          <div className="space-y-4">
            <LeaderboardPanel
              data={leaderboard}
              loading={loading}
              mode="admin"
              onDeleteAttempt={handleDeleteAttempt}
              onToggleDisqualify={handleToggleDisqualify}
            />

            <div className="kr-card flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <h3 className="font-display text-base">EXPORT & RESET SESI</h3>
                <p className="text-xs" style={{ color: "var(--sk-dim)" }}>
                  Unduh hasil klasemen CSV atau mulai sesi lomba baru dengan daftar peserta kosong.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="/api/admin/export"
                  className="kr-btn-inline no-underline"
                >
                  <Download size={15} />
                  <span>Export CSV</span>
                </a>
                <SakugaHoldButton
                  label="Tahan: Sesi Baru"
                  doneLabel="Sesi Baru Siap!"
                  onConfirm={() => sendControl("RESET_NEW_SESSION")}
                />
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Admin Command Palette Modal (Ctrl+K) */}
      <SakugaModal
        open={cmdOpen}
        title="COMMAND PALETTE ADMIN"
        subtitle="Cari dan jalankan perintah cepat sesi KeyRush."
        onClose={() => setCmdOpen(false)}
      >
        <input
          type="text"
          value={cmdQuery}
          onChange={(e) => setCmdQuery(e.target.value)}
          placeholder="Ketik perintah (freeze, hide, +1m, reveal, csv)..."
          autoFocus
          className="mb-3 w-full rounded-xl border-2 px-3.5 py-2.5 text-sm font-semibold"
          style={{
            borderColor: "var(--sk-ink)",
            backgroundColor: "var(--kr-surface)",
            color: "var(--sk-ink)",
          }}
        />
        <div className="max-h-72 space-y-1.5 overflow-y-auto">
          {filteredCommands.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setCmdOpen(false);
                item.run();
              }}
              className="flex w-full items-center justify-between rounded-xl border-2 px-3.5 py-2.5 text-left transition-colors hover:opacity-90"
              style={{
                borderColor: "var(--kr-border-subtle)",
                backgroundColor: "var(--kr-surface)",
              }}
            >
              <span className="text-sm font-bold">{item.label}</span>
              <span className="text-xs" style={{ color: "var(--sk-dim)" }}>
                {item.hint}
              </span>
            </button>
          ))}
          {filteredCommands.length === 0 && (
            <p className="py-4 text-center text-xs" style={{ color: "var(--sk-dim)" }}>
              Tidak ada perintah yang cocok dengan pencarian.
            </p>
          )}
        </div>
      </SakugaModal>

      <SakugaNotifyStack ref={notifyRef} />
    </div>
  );
}
