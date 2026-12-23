import type {
  AutoHideTargetMode,
  EventStatus,
  LanguageCode,
  LeaderboardMode,
  TextMode,
} from "@/db/schema";

export interface PublicEventInfo {
  id: string;
  title: string;
  requiresPin: boolean;
  status: EventStatus;
  eventDurationSec: number;
  startedAt: string | null;
  endsAt: string | null;
  pausedRemainingMs: number | null;
  testDurationSec: number;
  language: LanguageCode;
  textMode: TextMode;
  includePunctuation: boolean;
  includeNumbers: boolean;
  sameSeedForAll: boolean;
  minAccuracy: number;
  maxAttempts: number | null;
  effectiveVisibility: LeaderboardMode;
  effectiveFrozenAt: string | null;
  triggeredByAuto: boolean;
  totalParticipants: number;
}

export interface ParticipantSelfInfo {
  id: string;
  displayName: string;
  identifier: string | null;
  isDisqualified: boolean;
  attemptsCount: number;
  personalBestWpm: number | null;
  recentAttempts: Array<{
    id: string;
    netWpm: number;
    rawWpm: number;
    accuracy: number;
    consistency: number;
    qualifiesForLeaderboard: boolean;
    submittedAt: string;
  }>;
}

export interface EventStateResponse {
  serverNow: number;
  isAdmin: boolean;
  event: PublicEventInfo;
  participant: ParticipantSelfInfo | null;
}

export interface AdminEventInfo {
  id: string;
  title: string;
  pinCode: string | null;
  status: EventStatus;
  eventDurationSec: number;
  startedAt: string | null;
  endsAt: string | null;
  pausedRemainingMs: number | null;
  testDurationSec: number;
  language: LanguageCode;
  textMode: TextMode;
  customText: string | null;
  includePunctuation: boolean;
  includeNumbers: boolean;
  sameSeedForAll: boolean;
  wordSeed: number;
  minAccuracy: number;
  maxAttempts: number | null;
  leaderboardMode: LeaderboardMode;
  frozenAt: string | null;
  autoHideEnabled: boolean;
  autoHideMinutes: number;
  autoHideTargetMode: AutoHideTargetMode;
  effectiveVisibility: LeaderboardMode;
  effectiveFrozenAt: string | null;
  triggeredByAuto: boolean;
}

export interface LeaderboardEntryDTO {
  rank: number;
  participantId: string;
  displayName: string;
  identifier: string | null;
  bestAttemptId: string;
  netWpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  attemptsCount: number;
  achievedAt: string;
  isSuspicious: boolean;
  suspiciousReason: string | null;
  isDisqualified: boolean;
}

export interface LeaderboardPayloadDTO {
  visibility: LeaderboardMode;
  userEffectiveVisibility: LeaderboardMode;
  frozenAt: string | null;
  triggeredByAuto: boolean;
  eventStatus: EventStatus;
  totalParticipants: number;
  entries: LeaderboardEntryDTO[];
  myRank: number | null;
}

export interface SubmittedAttemptDTO {
  id: string;
  netWpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  correctChars: number;
  incorrectChars: number;
  extraChars: number;
  missedChars: number;
  qualifiesForLeaderboard: boolean;
  minAccuracy: number;
  isSuspicious: boolean;
  isNewPersonalBest: boolean;
  submittedAt: string;
}

export function formatCountdownMs(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSec = Math.ceil(safeMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatTimeClock(iso: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

export function languageLabel(lang: LanguageCode): string {
  if (lang === "id") return "Indonesia";
  if (lang === "en") return "English";
  return "Code (JS)";
}
