import { describe, expect, it } from "vitest";
import { computeEffectiveVisibility } from "../visibility";
import { rankLeaderboardEntries } from "../leaderboard";

describe("visibility & leaderboard ranking", () => {
  const t0 = new Date("2026-12-23T10:00:00.000Z");
  const endsAt = new Date("2026-12-23T10:10:00.000Z");

  it("auto-triggers FROZEN during final autoHideMinutes", () => {
    const visBefore = computeEffectiveVisibility(
      {
        status: "ACTIVE",
        endsAt,
        pausedRemainingMs: null,
        leaderboardMode: "VISIBLE",
        frozenAt: null,
        autoHideEnabled: true,
        autoHideMinutes: 2,
        autoHideTargetMode: "FROZEN",
      },
      new Date("2026-12-23T10:07:30.000Z")
    );
    expect(visBefore.effectiveVisibility).toBe("VISIBLE");

    const visInside = computeEffectiveVisibility(
      {
        status: "ACTIVE",
        endsAt,
        pausedRemainingMs: null,
        leaderboardMode: "VISIBLE",
        frozenAt: null,
        autoHideEnabled: true,
        autoHideMinutes: 2,
        autoHideTargetMode: "FROZEN",
      },
      new Date("2026-12-23T10:08:30.000Z")
    );
    expect(visInside.effectiveVisibility).toBe("FROZEN");
    expect(visInside.triggeredByAuto).toBe(true);
    expect(visInside.effectiveFrozenAt?.toISOString()).toBe(
      "2026-12-23T10:08:00.000Z"
    );
  });

  it("always unlocks visibility when event is REVEALED", () => {
    const vis = computeEffectiveVisibility(
      {
        status: "REVEALED",
        endsAt,
        pausedRemainingMs: null,
        leaderboardMode: "HIDDEN",
        frozenAt: null,
        autoHideEnabled: true,
        autoHideMinutes: 2,
        autoHideTargetMode: "HIDDEN",
      },
      new Date("2026-12-23T10:12:00.000Z")
    );
    expect(vis.effectiveVisibility).toBe("VISIBLE");
  });

  it("enforces Best Score deduplication, tie-breakers, FROZEN cutoff, and HIDDEN anti-peek", () => {
    const participants = [
      { id: "p1", displayName: "Raka", identifier: "IF-01", isDisqualified: false },
      { id: "p2", displayName: "Dina", identifier: "IF-02", isDisqualified: false },
      { id: "p3", displayName: "Budi", identifier: null, isDisqualified: false },
    ];

    const freezeAt = new Date(t0.getTime() + 480_000); // minute 8

    const attempts = [
      // Raka: 2 attempts before freeze (best = 100 WPM, 96%)
      {
        id: "a1",
        participantId: "p1",
        status: "COMPLETED",
        submittedAt: new Date(t0.getTime() + 60_000),
        netWpm: 90,
        rawWpm: 94,
        accuracy: 95,
        consistency: 88,
        qualifiesForLeaderboard: true,
        isSuspicious: false,
        suspiciousReason: null,
        isDeleted: false,
      },
      {
        id: "a2",
        participantId: "p1",
        status: "COMPLETED",
        submittedAt: new Date(t0.getTime() + 180_000),
        netWpm: 100,
        rawWpm: 103,
        accuracy: 96,
        consistency: 90,
        qualifiesForLeaderboard: true,
        isSuspicious: false,
        suspiciousReason: null,
        isDeleted: false,
      },
      // Dina: same 100 WPM before freeze, HIGHER accuracy 99% -> wins tie-breaker!
      {
        id: "a3",
        participantId: "p2",
        status: "COMPLETED",
        submittedAt: new Date(t0.getTime() + 240_000),
        netWpm: 100,
        rawWpm: 101,
        accuracy: 99,
        consistency: 92,
        qualifiesForLeaderboard: true,
        isSuspicious: false,
        suspiciousReason: null,
        isDeleted: false,
      },
      // Budi: 130 WPM submitted AFTER freezeAt!
      {
        id: "a4",
        participantId: "p3",
        status: "COMPLETED",
        submittedAt: new Date(t0.getTime() + 510_000),
        netWpm: 130,
        rawWpm: 132,
        accuracy: 98,
        consistency: 95,
        qualifiesForLeaderboard: true,
        isSuspicious: false,
        suspiciousReason: null,
        isDeleted: false,
      },
    ];

    // User view when FROZEN: Budi's post-freeze 130 WPM MUST NOT appear; Dina beats Raka via accuracy tie-break
    const frozenUser = rankLeaderboardEntries({
      participants,
      attempts,
      effectiveVisibility: "FROZEN",
      effectiveFrozenAt: freezeAt,
      isAdmin: false,
      viewerParticipantId: "p1",
    });
    expect(frozenUser.entries.map((e) => e.displayName)).toEqual(["Dina", "Raka"]);
    expect(frozenUser.myRank).toBe(2);

    // Admin view when FROZEN: sees Budi #1 live!
    const frozenAdmin = rankLeaderboardEntries({
      participants,
      attempts,
      effectiveVisibility: "FROZEN",
      effectiveFrozenAt: freezeAt,
      isAdmin: true,
    });
    expect(frozenAdmin.entries.map((e) => e.displayName)).toEqual([
      "Budi",
      "Dina",
      "Raka",
    ]);

    // User view when HIDDEN: strictly empty array (anti-peek)
    const hiddenUser = rankLeaderboardEntries({
      participants,
      attempts,
      effectiveVisibility: "HIDDEN",
      effectiveFrozenAt: null,
      isAdmin: false,
      viewerParticipantId: "p1",
    });
    expect(hiddenUser.entries).toEqual([]);
    expect(hiddenUser.myRank).toBeNull();
  });
});
