export interface EvaluateAttemptInput {
  expectedWords: string;
  typedText: string;
  durationSec: number;
  keystrokesTotal?: number;
  keystrokesCorrect?: number;
  wpmBuckets?: number[];
  minAccuracy: number;
  startedAt: Date;
  submittedAt: Date;
  eventEndsAt: Date | null;
}

export interface EvaluatedMetrics {
  netWpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  correctChars: number;
  incorrectChars: number;
  extraChars: number;
  missedChars: number;
  qualifiesForLeaderboard: boolean;
  isSuspicious: boolean;
  suspiciousReason: string | null;
}

export type EvaluateAttemptResult =
  | { ok: true; metrics: EvaluatedMetrics }
  | {
      ok: false;
      code: "EVENT_ENDED" | "TOO_FAST_SUBMIT" | "ATTEMPT_TIMEOUT" | "EMPTY_SUBMISSION";
      message: string;
    };

const HARD_CUTOFF_GRACE_MS = 1500;
const MIN_DURATION_TOLERANCE_SEC = 1.5;
const MAX_DURATION_OVERAGE_SEC = 12;

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function computeConsistency(wpmBuckets: number[] | undefined): number {
  if (!wpmBuckets || wpmBuckets.length < 2) {
    return 100;
  }
  const finite = wpmBuckets.filter((v) => Number.isFinite(v) && v >= 0);
  if (finite.length < 2) {
    return 100;
  }
  const mean = finite.reduce((sum, v) => sum + v, 0) / finite.length;
  if (mean <= 0) {
    return 0;
  }
  const variance =
    finite.reduce((sum, v) => sum + (v - mean) ** 2, 0) / finite.length;
  const stdDev = Math.sqrt(variance);
  const cv = stdDev / mean;
  const score = Math.max(0, Math.min(100, (1 - cv) * 100));
  return round1(score);
}

export function evaluateAttempt(
  input: EvaluateAttemptInput
): EvaluateAttemptResult {
  const {
    expectedWords,
    typedText,
    durationSec,
    keystrokesTotal,
    keystrokesCorrect,
    wpmBuckets,
    minAccuracy,
    startedAt,
    submittedAt,
    eventEndsAt,
  } = input;

  // 1. Enforce Hard Cutoff against server eventEndsAt
  if (
    eventEndsAt &&
    submittedAt.getTime() > eventEndsAt.getTime() + HARD_CUTOFF_GRACE_MS
  ) {
    return {
      ok: false,
      code: "EVENT_ENDED",
      message: "Waktu event telah habis (Hard Cutoff). Percobaan dibatalkan.",
    };
  }

  // 2. Enforce wall-clock duration sanity
  const elapsedSec = (submittedAt.getTime() - startedAt.getTime()) / 1000;
  if (elapsedSec < durationSec - MIN_DURATION_TOLERANCE_SEC) {
    return {
      ok: false,
      code: "TOO_FAST_SUBMIT",
      message: "Durasi pengiriman tidak sesuai dengan waktu test yang ditentukan.",
    };
  }
  if (elapsedSec > durationSec + MAX_DURATION_OVERAGE_SEC) {
    return {
      ok: false,
      code: "ATTEMPT_TIMEOUT",
      message: "Batas waktu pengiriman percobaan telah terlewati.",
    };
  }

  const normalizedTyped = typedText.replace(/\r?\n/g, " ");
  if (normalizedTyped.trim().length === 0) {
    return {
      ok: false,
      code: "EMPTY_SUBMISSION",
      message: "Belum ada teks yang diketik pada percobaan ini.",
    };
  }

  const expectedList = expectedWords.trim().split(/\s+/).filter(Boolean);
  const typedList = normalizedTyped.split(" ");
  const trailingSpace = normalizedTyped.endsWith(" ");
  const activeWordCount = trailingSpace
    ? Math.max(0, typedList.length - 1)
    : typedList.length;

  let correctChars = 0;
  let incorrectChars = 0;
  let extraChars = 0;
  let missedChars = 0;
  let correctSpaces = 0;

  const limit = Math.min(activeWordCount, expectedList.length);
  for (let i = 0; i < limit; i++) {
    const exp = expectedList[i];
    const typ = typedList[i] ?? "";
    const isCompletedWord = i < activeWordCount - 1 || trailingSpace;

    const minLen = Math.min(exp.length, typ.length);
    let wordCorrect = 0;
    let wordIncorrect = 0;

    for (let c = 0; c < minLen; c++) {
      if (typ[c] === exp[c]) {
        wordCorrect++;
      } else {
        wordIncorrect++;
      }
    }

    const wordExtra = Math.max(0, typ.length - exp.length);
    const wordMissed = isCompletedWord
      ? Math.max(0, exp.length - typ.length)
      : 0;

    correctChars += wordCorrect;
    incorrectChars += wordIncorrect;
    extraChars += wordExtra;
    missedChars += wordMissed;

    if (isCompletedWord && wordIncorrect === 0 && wordExtra === 0 && wordMissed === 0) {
      correctSpaces++;
    }
  }

  const minutes = Math.max(durationSec, 1) / 60;
  const totalCorrectWithSpaces = correctChars + correctSpaces;
  const totalRawChars = normalizedTyped.length;

  const netWpm = round1(Math.max(0, totalCorrectWithSpaces / 5 / minutes));
  const rawWpm = round1(Math.max(0, totalRawChars / 5 / minutes));

  // Accuracy combines server-verified final chars and optional keystroke telemetry
  const denominator = Math.max(
    1,
    correctChars + incorrectChars + extraChars + missedChars
  );
  const finalCharAccuracy = (correctChars / denominator) * 100;

  let accuracy = finalCharAccuracy;
  if (
    typeof keystrokesTotal === "number" &&
    typeof keystrokesCorrect === "number" &&
    keystrokesTotal >= totalRawChars &&
    keystrokesCorrect >= 0 &&
    keystrokesCorrect <= keystrokesTotal
  ) {
    const keystrokeAcc = (keystrokesCorrect / Math.max(1, keystrokesTotal)) * 100;
    accuracy = Math.min(finalCharAccuracy, keystrokeAcc);
  }
  accuracy = round1(Math.max(0, Math.min(100, accuracy)));

  const consistency = computeConsistency(wpmBuckets);

  const suspiciousReasons: string[] = [];
  if (netWpm > 250) {
    suspiciousReasons.push(`Net WPM ekstrem (${netWpm})`);
  }
  if (rawWpm > 300) {
    suspiciousReasons.push(`Raw WPM ekstrem (${rawWpm})`);
  }

  const isSuspicious = suspiciousReasons.length > 0;
  const qualifiesForLeaderboard = accuracy >= minAccuracy && netWpm > 0;

  return {
    ok: true,
    metrics: {
      netWpm,
      rawWpm,
      accuracy,
      consistency,
      correctChars,
      incorrectChars,
      extraChars,
      missedChars,
      qualifiesForLeaderboard,
      isSuspicious,
      suspiciousReason:
        suspiciousReasons.length > 0 ? suspiciousReasons.join("; ") : null,
    },
  };
}
