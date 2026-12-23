import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { attempts, participants, type EventRow, type LeaderboardMode } from "@/db/schema";
import { computeEffectiveVisibility } from "./visibility";

export interface LeaderboardParticipantInput {
  id: string;
  displayName: string;
  identifier: string | null;
  isDisqualified: boolean;
}

export interface LeaderboardAttemptInput {
  id: string;
  participantId: string;
  status: string;
  submittedAt: Date | null;
  netWpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  qualifiesForLeaderboard: boolean;
  isSuspicious: boolean;
  suspiciousReason: string | null;
  isDeleted: boolean;
}

export interface LeaderboardEntry {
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

export interface LeaderboardResponsePayload {
  visibility: LeaderboardMode;
  userEffectiveVisibility: LeaderboardMode;
  frozenAt: string | null;
  triggeredByAuto: boolean;
  eventStatus: EventRow["status"];
  totalParticipants: number;
  entries: LeaderboardEntry[];
  myRank: number | null;
}

function compareAttemptPriority(
  a: LeaderboardAttemptInput,
  b: LeaderboardAttemptInput
): number {
  if (b.netWpm !== a.netWpm) return b.netWpm - a.netWpm;
  if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
  if (b.rawWpm !== a.rawWpm) return b.rawWpm - a.rawWpm;
  const aTime = a.submittedAt ? a.submittedAt.getTime() : Number.MAX_SAFE_INTEGER;
  const bTime = b.submittedAt ? b.submittedAt.getTime() : Number.MAX_SAFE_INTEGER;
  return aTime - bTime;
}

export function rankLeaderboardEntries(params: {
  participants: LeaderboardParticipantInput[];
  attempts: LeaderboardAttemptInput[];
  effectiveVisibility: LeaderboardMode;
  effectiveFrozenAt: Date | null;
  isAdmin: boolean;
  viewerParticipantId?: string | null;
}): {
  entries: LeaderboardEntry[];
  myRank: number | null;
} {
  const {
    participants: participantList,
    attempts: attemptList,
    effectiveVisibility,
    effectiveFrozenAt,
    isAdmin,
    viewerParticipantId,
  } = params;

  // Anti-peek: non-admin users receive zero entries when HIDDEN
  if (!isAdmin && effectiveVisibility === "HIDDEN") {
    return { entries: [], myRank: null };
  }

  const participantMap = new Map<string, LeaderboardParticipantInput>();
  for (const p of participantList) {
    participantMap.set(p.id, p);
  }

  const freezeCutoffMs =
    !isAdmin && effectiveVisibility === "FROZEN" && effectiveFrozenAt
      ? effectiveFrozenAt.getTime()
      : null;

  const attemptCountByParticipant = new Map<string, number>();
  const bestByParticipant = new Map<string, LeaderboardAttemptInput>();

  for (const att of attemptList) {
    if (att.isDeleted || att.status !== "COMPLETED" || !att.submittedAt) {
      continue;
    }
    const p = participantMap.get(att.participantId);
    if (!p) continue;
    if (!isAdmin && p.isDisqualified) continue;

    // Server-side freeze enforcement: exclude any attempt submitted after frozenAt
    if (freezeCutoffMs !== null && att.submittedAt.getTime() > freezeCutoffMs) {
      continue;
    }

    attemptCountByParticipant.set(
      att.participantId,
      (attemptCountByParticipant.get(att.participantId) ?? 0) + 1
    );

    if (!att.qualifiesForLeaderboard) {
      continue;
    }

    const existing = bestByParticipant.get(att.participantId);
    if (!existing || compareAttemptPriority(att, existing) < 0) {
      bestByParticipant.set(att.participantId, att);
    }
  }

  const qualifyingRows = Array.from(bestByParticipant.values()).sort(
    compareAttemptPriority
  );

  // For admin, put disqualified participants at the bottom so admin can still inspect/reinstate them
  const activeRows = qualifyingRows.filter(
    (att) => !participantMap.get(att.participantId)?.isDisqualified
  );
  const disqualifiedRows = isAdmin
    ? qualifyingRows.filter(
        (att) => participantMap.get(att.participantId)?.isDisqualified
      )
    : [];

  const entries: LeaderboardEntry[] = [];
  let rank = 1;
  for (const att of activeRows) {
    const p = participantMap.get(att.participantId)!;
    entries.push({
      rank,
      participantId: p.id,
      displayName: p.displayName,
      identifier: p.identifier,
      bestAttemptId: att.id,
      netWpm: att.netWpm,
      rawWpm: att.rawWpm,
      accuracy: att.accuracy,
      consistency: att.consistency,
      attemptsCount: attemptCountByParticipant.get(p.id) ?? 1,
      achievedAt: att.submittedAt!.toISOString(),
      isSuspicious: att.isSuspicious,
      suspiciousReason: att.suspiciousReason,
      isDisqualified: false,
    });
    rank++;
  }

  for (const att of disqualifiedRows) {
    const p = participantMap.get(att.participantId)!;
    entries.push({
      rank: 0,
      participantId: p.id,
      displayName: p.displayName,
      identifier: p.identifier,
      bestAttemptId: att.id,
      netWpm: att.netWpm,
      rawWpm: att.rawWpm,
      accuracy: att.accuracy,
      consistency: att.consistency,
      attemptsCount: attemptCountByParticipant.get(p.id) ?? 1,
      achievedAt: att.submittedAt!.toISOString(),
      isSuspicious: att.isSuspicious,
      suspiciousReason: att.suspiciousReason,
      isDisqualified: true,
    });
  }

  const myEntry = viewerParticipantId
    ? entries.find((e) => e.participantId === viewerParticipantId && e.rank > 0)
    : undefined;

  return {
    entries,
    myRank: myEntry ? myEntry.rank : null,
  };
}

export async function fetchLeaderboardForEvent(
  event: EventRow,
  options: {
    isAdmin: boolean;
    viewerParticipantId?: string | null;
    now?: Date;
  }
): Promise<LeaderboardResponsePayload> {
  const now = options.now ?? new Date();
  const vis = computeEffectiveVisibility(event, now);

  // Select only minimal columns (no SELECT * overfetching)
  const participantRows = await db
    .select({
      id: participants.id,
      displayName: participants.displayName,
      identifier: participants.identifier,
      isDisqualified: participants.isDisqualified,
    })
    .from(participants)
    .where(eq(participants.eventId, event.id));

  const totalParticipants = participantRows.filter((p) => !p.isDisqualified).length;

  if (!options.isAdmin && vis.effectiveVisibility === "HIDDEN") {
    return {
      visibility: "HIDDEN",
      userEffectiveVisibility: "HIDDEN",
      frozenAt: null,
      triggeredByAuto: vis.triggeredByAuto,
      eventStatus: event.status,
      totalParticipants,
      entries: [],
      myRank: null,
    };
  }

  const attemptRows = await db
    .select({
      id: attempts.id,
      participantId: attempts.participantId,
      status: attempts.status,
      submittedAt: attempts.submittedAt,
      netWpm: attempts.netWpm,
      rawWpm: attempts.rawWpm,
      accuracy: attempts.accuracy,
      consistency: attempts.consistency,
      qualifiesForLeaderboard: attempts.qualifiesForLeaderboard,
      isSuspicious: attempts.isSuspicious,
      suspiciousReason: attempts.suspiciousReason,
      isDeleted: attempts.isDeleted,
    })
    .from(attempts)
    .where(
      and(
        eq(attempts.eventId, event.id),
        eq(attempts.status, "COMPLETED"),
        eq(attempts.isDeleted, false)
      )
    );

  const ranked = rankLeaderboardEntries({
    participants: participantRows,
    attempts: attemptRows,
    effectiveVisibility: vis.effectiveVisibility,
    effectiveFrozenAt: vis.effectiveFrozenAt,
    isAdmin: options.isAdmin,
    viewerParticipantId: options.viewerParticipantId,
  });

  return {
    visibility: options.isAdmin ? "VISIBLE" : vis.effectiveVisibility,
    userEffectiveVisibility: vis.effectiveVisibility,
    frozenAt: vis.effectiveFrozenAt ? vis.effectiveFrozenAt.toISOString() : null,
    triggeredByAuto: vis.triggeredByAuto,
    eventStatus: event.status,
    totalParticipants,
    entries: ranked.entries,
    myRank: ranked.myRank,
  };
}
