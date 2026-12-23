"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, AlertOctagon, Flame } from "lucide-react";
import {
  SakugaButton,
  SakugaDial,
  SakugaProgress,
} from "@/components/sakuga/SakugaControls";
import { fireSakugaMilestone } from "@/components/sakuga/loader";

export interface TypingCompletePayload {
  attemptId: string;
  typedText: string;
  keystrokesTotal: number;
  keystrokesCorrect: number;
  wpmBuckets: number[];
}

interface TypingEngineProps {
  mode: "competitive" | "warmup";
  words: string[];
  attemptId: string | null;
  durationSec: number;
  eventRemainingMs: number | null;
  disabledReason?: string | null;
  loadingAttempt?: boolean;
  onRequestNewAttempt: () => void;
  onComplete: (payload: TypingCompletePayload) => void;
  onHardCutoff: () => void;
}

const STREAK_MILESTONES = new Set([15, 30, 50, 75, 100]);

export function TypingEngine({
  mode,
  words,
  attemptId,
  durationSec,
  eventRemainingMs,
  disabledReason = null,
  loadingAttempt = false,
  onRequestNewAttempt,
  onComplete,
  onHardCutoff,
}: TypingEngineProps) {
  const [typedText, setTypedText] = useState("");
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(durationSec);
  const [liveWpm, setLiveWpm] = useState<number>(0);
  const [liveAcc, setLiveAcc] = useState<number>(100);
  const [streak, setStreak] = useState<number>(0);
  const [milestoneBanner, setMilestoneBanner] = useState<string | null>(null);
  const [isFocused, setIsFocused] = useState<boolean>(true);
  const [submitted, setSubmitted] = useState<boolean>(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const activeWordRef = useRef<HTMLSpanElement | null>(null);
  const keystrokesTotalRef = useRef(0);
  const keystrokesCorrectRef = useRef(0);
  const wpmBucketsRef = useRef<number[]>([]);
  const lastBucketSecondRef = useRef<number>(0);
  const typedTextRef = useRef("");
  const submittedRef = useRef(false);
  const lastStreakFiredRef = useRef(0);

  // Reset engine state whenever attemptId or words change
  useEffect(() => {
    setTypedText("");
    typedTextRef.current = "";
    setStartedAtMs(null);
    setRemainingSec(durationSec);
    setLiveWpm(0);
    setLiveAcc(100);
    setStreak(0);
    setMilestoneBanner(null);
    setSubmitted(false);
    submittedRef.current = false;
    keystrokesTotalRef.current = 0;
    keystrokesCorrectRef.current = 0;
    wpmBucketsRef.current = [];
    lastBucketSecondRef.current = 0;
    lastStreakFiredRef.current = 0;
    if (viewportRef.current) {
      viewportRef.current.scrollTop = 0;
    }
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
  }, [attemptId, words, durationSec]);

  const computeQuickStats = useCallback(
    (text: string, elapsedMs: number) => {
      const typedWords = text.split(" ");
      const trailingSpace = text.endsWith(" ");
      const completedCount = trailingSpace
        ? Math.max(0, typedWords.length - 1)
        : Math.max(0, typedWords.length - 1);

      let correctChars = 0;
      let correctSpaces = 0;
      let cleanStreak = 0;

      for (let i = 0; i < typedWords.length && i < words.length; i++) {
        const exp = words[i];
        const typ = typedWords[i];
        let wordWrong = false;
        for (let c = 0; c < Math.min(exp.length, typ.length); c++) {
          if (typ[c] === exp[c]) correctChars++;
          else wordWrong = true;
        }
        if (typ.length > exp.length) wordWrong = true;
        if (i < completedCount) {
          if (!wordWrong && typ.length === exp.length) {
            correctSpaces++;
            cleanStreak++;
          } else {
            cleanStreak = 0;
          }
        }
      }

      const minutes = Math.max(elapsedMs / 60_000, 1 / 60);
      const wpm = Math.round(((correctChars + correctSpaces) / 5) / minutes);
      const totalK = Math.max(1, keystrokesTotalRef.current);
      const acc = Math.round(
        Math.min(100, (keystrokesCorrectRef.current / totalK) * 100)
      );
      return { wpm, acc, cleanStreak };
    },
    [words]
  );

  // Hard Cutoff guard for competitive mode
  useEffect(() => {
    if (mode !== "competitive") return;
    if (eventRemainingMs !== null && eventRemainingMs <= 0 && !submittedRef.current) {
      submittedRef.current = true;
      setSubmitted(true);
      onHardCutoff();
    }
  }, [mode, eventRemainingMs, onHardCutoff]);

  // Countdown tick while attempt is running
  useEffect(() => {
    if (startedAtMs === null || submitted) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      const elapsedMs = now - startedAtMs;
      const elapsedSec = elapsedMs / 1000;
      const left = Math.max(0, durationSec - elapsedSec);
      setRemainingSec(left);

      const { wpm, acc } = computeQuickStats(typedTextRef.current, elapsedMs);
      setLiveWpm(wpm);
      setLiveAcc(acc);

      const wholeSec = Math.floor(elapsedSec);
      if (wholeSec > lastBucketSecondRef.current) {
        lastBucketSecondRef.current = wholeSec;
        wpmBucketsRef.current.push(wpm);
      }

      if (left <= 0 && !submittedRef.current) {
        submittedRef.current = true;
        setSubmitted(true);
        window.clearInterval(timer);
        if (mode === "competitive" && attemptId) {
          onComplete({
            attemptId,
            typedText: typedTextRef.current,
            keystrokesTotal: keystrokesTotalRef.current,
            keystrokesCorrect: keystrokesCorrectRef.current,
            wpmBuckets: [...wpmBucketsRef.current],
          });
        } else {
          // Warmup complete
          onComplete({
            attemptId: "warmup",
            typedText: typedTextRef.current,
            keystrokesTotal: keystrokesTotalRef.current,
            keystrokesCorrect: keystrokesCorrectRef.current,
            wpmBuckets: [...wpmBucketsRef.current],
          });
        }
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [
    startedAtMs,
    submitted,
    durationSec,
    computeQuickStats,
    mode,
    attemptId,
    onComplete,
  ]);

  // Keep active word scrolled smoothly into view (3-line viewport)
  const typedWords = useMemo(() => typedText.split(" "), [typedText]);
  const activeWordIdx = Math.min(typedWords.length - 1, Math.max(0, words.length - 1));

  useEffect(() => {
    const vp = viewportRef.current;
    const wordEl = activeWordRef.current;
    if (!vp || !wordEl) return;
    const topOffset = wordEl.offsetTop;
    const lineHeight = 52;
    if (topOffset > lineHeight) {
      vp.scrollTop = topOffset - lineHeight;
    } else {
      vp.scrollTop = 0;
    }
  }, [activeWordIdx]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (submitted || disabledReason || loadingAttempt) return;
    const nextVal = e.target.value;
    const prevVal = typedTextRef.current;

    // Block sudden multi-character paste injection
    if (nextVal.length - prevVal.length > 4) {
      return;
    }

    // Prevent starting with leading space or double spaces
    if (nextVal === " " || nextVal.endsWith("  ")) {
      return;
    }

    if (startedAtMs === null && nextVal.length > 0) {
      setStartedAtMs(Date.now());
    }

    if (nextVal.length > prevVal.length) {
      const added = nextVal.slice(prevVal.length);
      for (const ch of added) {
        keystrokesTotalRef.current++;
        const currentParts = nextVal.split(" ");
        const wIdx = Math.max(0, currentParts.length - 1);
        const curWord = currentParts[wIdx] ?? "";
        const expWord = words[wIdx] ?? "";
        if (ch === " ") {
          const prevWordTyped = currentParts[wIdx - 1] ?? "";
          const prevWordExp = words[wIdx - 1] ?? "";
          if (prevWordTyped === prevWordExp) {
            keystrokesCorrectRef.current++;
          }
        } else {
          const charPos = curWord.length - 1;
          if (charPos >= 0 && expWord[charPos] === ch) {
            keystrokesCorrectRef.current++;
          }
        }
      }
    }

    typedTextRef.current = nextVal;
    setTypedText(nextVal);

    const elapsedMs = startedAtMs ? Date.now() - startedAtMs : 1000;
    const { wpm, acc, cleanStreak } = computeQuickStats(nextVal, elapsedMs);
    setLiveWpm(wpm);
    setLiveAcc(acc);
    setStreak(cleanStreak);

    if (
      STREAK_MILESTONES.has(cleanStreak) &&
      cleanStreak > lastStreakFiredRef.current
    ) {
      lastStreakFiredRef.current = cleanStreak;
      setMilestoneBanner(`STREAK ${cleanStreak} KATA!`);
      const rect = viewportRef.current?.getBoundingClientRect();
      fireSakugaMilestone(
        "streak",
        rect ? { x: rect.left + rect.width * 0.5, y: rect.top + 12 } : undefined
      );
      window.setTimeout(() => {
        setMilestoneBanner((cur) =>
          cur === `STREAK ${cleanStreak} KATA!` ? null : cur
        );
      }, 1700);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      if (!disabledReason && !loadingAttempt) {
        onRequestNewAttempt();
      }
    }
  };

  const progressRatio =
    startedAtMs === null
      ? 0
      : Math.min(1, (durationSec - remainingSec) / Math.max(1, durationSec));

  const insufficientTime =
    mode === "competitive" &&
    startedAtMs === null &&
    eventRemainingMs !== null &&
    eventRemainingMs < durationSec * 1000;

  return (
    <div className="space-y-4">
      {/* Top live telemetry bar: Test Timer + WPM + Accuracy + Sakuga Tachometer */}
      <div className="kr-card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
              {mode === "warmup" ? "Latihan (Warm-Up)" : "Sisa Test"}
            </div>
            <div
              className="font-mono-typing text-3xl font-bold tabular-nums"
              style={{
                color:
                  remainingSec <= 5 && startedAtMs !== null
                    ? "var(--kr-error)"
                    : "var(--kr-caret)",
              }}
            >
              {Math.ceil(remainingSec)}s
            </div>
          </div>

          <div>
            <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
              Live WPM
            </div>
            <div className="font-mono-typing text-3xl font-bold tabular-nums">
              {liveWpm}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold uppercase" style={{ color: "var(--sk-dim)" }}>
              Akurasi
            </div>
            <div className="font-mono-typing text-3xl font-bold tabular-nums">
              {liveAcc}%
            </div>
          </div>

          {streak >= 5 && (
            <div
              className="inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-extrabold"
              style={{
                borderColor: "var(--sk-acc)",
                color: "var(--sk-acc)",
              }}
            >
              <Flame size={14} />
              <span>{streak} streak</span>
            </div>
          )}
        </div>

        <div className="hidden sm:block" style={{ transform: "scale(0.76)", transformOrigin: "right center", margin: "-22px 0" }}>
          <SakugaDial wpm={liveWpm} />
        </div>
      </div>

      {/* Main typing card */}
      <div
        className="kr-card relative p-5 sm:p-7"
        onClick={() => inputRef.current?.focus()}
      >
        {milestoneBanner && (
          <div
            className="pointer-events-none absolute -top-4 left-1/2 z-20 -translate-x-1/2 rounded-xl border-2 px-4 py-1 font-display text-sm tracking-wide"
            style={{
              backgroundColor: "var(--sk-acc)",
              borderColor: "var(--sk-ink)",
              color: "#ffffff",
            }}
          >
            {milestoneBanner}
          </div>
        )}

        {/* Hidden input capturing keystrokes cleanly with copy/paste disabled */}
        <input
          ref={inputRef}
          type="text"
          value={typedText}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onPaste={(e) => e.preventDefault()}
          onCopy={(e) => e.preventDefault()}
          onCut={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
          disabled={Boolean(disabledReason) || insufficientTime || loadingAttempt || submitted}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="Area mengetik KeyRush"
          className="sr-only"
        />

        {disabledReason || insufficientTime ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <AlertOctagon
              size={34}
              className="mb-3"
              style={{ color: "var(--kr-error)" }}
            />
            <p className="font-display text-xl">
              {insufficientTime
                ? "Sisa Waktu Event Tidak Cukup (Hard Cutoff)"
                : "Arena Mengetik Terkunci"}
            </p>
            <p className="mt-2 max-w-md text-sm" style={{ color: "var(--sk-dim)" }}>
              {insufficientTime
                ? `Sisa waktu event kurang dari ${durationSec} detik. Percobaan baru dikunci karena tidak akan sempat selesai sebelum waktu habis.`
                : disabledReason}
            </p>
          </div>
        ) : loadingAttempt ? (
          <div className="py-12 text-center text-sm font-semibold" style={{ color: "var(--sk-dim)" }}>
            Menyiapkan daftar kata dari server...
          </div>
        ) : (
          <>
            <div
              ref={viewportRef}
              className="font-mono-typing relative h-[156px] overflow-hidden select-none text-2xl leading-[52px] sm:text-[26px]"
              onContextMenu={(e) => e.preventDefault()}
            >
              <div className="flex flex-wrap gap-x-3.5 gap-y-0">
                {words.slice(0, 140).map((word, wIdx) => {
                  const typedWord = typedWords[wIdx] ?? "";
                  const isActive = wIdx === activeWordIdx;
                  const isPast = wIdx < activeWordIdx;
                  const extraChars =
                    typedWord.length > word.length
                      ? typedWord.slice(word.length)
                      : "";
                  const hasWordError =
                    isPast && typedWord !== word;

                  return (
                    <span
                      key={`${wIdx}-${word}`}
                      ref={isActive ? activeWordRef : undefined}
                      className="relative inline-flex"
                      style={{
                        textDecoration: hasWordError ? "underline" : undefined,
                        textDecorationColor: hasWordError
                          ? "var(--kr-error)"
                          : undefined,
                        textUnderlineOffset: "6px",
                      }}
                    >
                      {word.split("").map((ch, cIdx) => {
                        const typedChar = typedWord[cIdx];
                        let color = "var(--sk-dim)";
                        if (typedChar !== undefined) {
                          color =
                            typedChar === ch
                              ? "var(--sk-ink)"
                              : "var(--kr-error)";
                        }
                        const showCaretBefore =
                          isActive && cIdx === typedWord.length && !submitted;

                        return (
                          <span
                            key={cIdx}
                            className="relative"
                            style={{ color }}
                          >
                            {showCaretBefore && (
                              <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute -left-[1px] top-[9px] h-[32px] w-[3px] rounded-full ${
                                  startedAtMs === null ? "kr-caret-idle" : ""
                                }`}
                                style={{ backgroundColor: "var(--kr-caret)" }}
                              />
                            )}
                            {ch}
                          </span>
                        );
                      })}

                      {extraChars.split("").map((ech, eIdx) => (
                        <span
                          key={`extra-${eIdx}`}
                          style={{ color: "var(--kr-error)", opacity: 0.85 }}
                        >
                          {ech}
                        </span>
                      ))}

                      {isActive &&
                        typedWord.length >= word.length &&
                        !submitted && (
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none inline-block h-[32px] w-[3px] self-center rounded-full ${
                              startedAtMs === null ? "kr-caret-idle" : ""
                            }`}
                            style={{ backgroundColor: "var(--kr-caret)" }}
                          />
                        )}
                    </span>
                  );
                })}
              </div>
            </div>

            {!isFocused && !submitted && (
              <button
                type="button"
                onClick={() => inputRef.current?.focus()}
                className="mt-3 w-full rounded-xl border-2 py-2 text-center text-xs font-bold"
                style={{
                  borderColor: "var(--sk-pri)",
                  backgroundColor: "var(--kr-surface)",
                  color: "var(--sk-ink)",
                }}
              >
                Klik di sini atau tekan tombol apa saja untuk fokus mengetik
              </button>
            )}

            <div className="mt-5">
              <SakugaProgress
                progress={progressRatio}
                label="Durasi percobaan"
                doneLabel="Selesai!"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs" style={{ color: "var(--sk-dim)" }}>
                {startedAtMs === null
                  ? "Mulai mengetik kata pertama untuk menjalankan timer. Copy-paste diblokir."
                  : "Tekan Tab kapan saja untuk restart cepat dengan percobaan baru."}
              </p>
              <SakugaButton
                variant="secondary"
                onClick={onRequestNewAttempt}
                disabled={loadingAttempt}
              >
                <span className="inline-flex items-center gap-1.5">
                  <RotateCcw size={14} />
                  Restart (Tab)
                </span>
              </SakugaButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
