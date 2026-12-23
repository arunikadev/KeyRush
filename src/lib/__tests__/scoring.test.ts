import { describe, expect, it } from "vitest";
import { computeConsistency, evaluateAttempt } from "../scoring";

describe("evaluateAttempt", () => {
  const baseStart = new Date("2026-12-23T10:00:00.000Z");

  it("computes accurate Monkeytype Net WPM, Raw WPM, and Accuracy", () => {
    // 5 words = "satu dua tiga empat lima" (24 chars typed across 30s -> 24/5 / 0.5 = 9.6 WPM)
    // Better: 50 chars exact in 30s = 20.0 WPM
    const expected = "cepat tepat fokus juara kunci cepat tepat fokus juara";
    const typed = "cepat tepat fokus juara kunci cepat tepat fokus ju"; // 50 chars exact
    const res = evaluateAttempt({
      expectedWords: expected,
      typedText: typed,
      durationSec: 30,
      keystrokesTotal: 50,
      keystrokesCorrect: 50,
      wpmBuckets: [20, 20, 20, 20],
      minAccuracy: 80,
      startedAt: baseStart,
      submittedAt: new Date(baseStart.getTime() + 30_200),
      eventEndsAt: new Date(baseStart.getTime() + 120_000),
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.metrics.netWpm).toBe(20);
      expect(res.metrics.rawWpm).toBe(20);
      expect(res.metrics.accuracy).toBe(100);
      expect(res.metrics.consistency).toBe(100);
      expect(res.metrics.qualifiesForLeaderboard).toBe(true);
      expect(res.metrics.isSuspicious).toBe(false);
    }
  });

  it("enforces Hard Cutoff when submitted after eventEndsAt + grace", () => {
    const res = evaluateAttempt({
      expectedWords: "satu dua tiga empat lima",
      typedText: "satu dua tiga",
      durationSec: 30,
      minAccuracy: 80,
      startedAt: baseStart,
      submittedAt: new Date(baseStart.getTime() + 30_000),
      eventEndsAt: new Date(baseStart.getTime() + 25_000),
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe("EVENT_ENDED");
    }
  });

  it("rejects suspiciously early submissions (wall-clock anti-cheat)", () => {
    const res = evaluateAttempt({
      expectedWords: "satu dua tiga empat lima",
      typedText: "satu dua tiga",
      durationSec: 30,
      minAccuracy: 80,
      startedAt: baseStart,
      submittedAt: new Date(baseStart.getTime() + 8_000),
      eventEndsAt: new Date(baseStart.getTime() + 300_000),
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe("TOO_FAST_SUBMIT");
    }
  });

  it("disqualifies attempt from leaderboard when below minAccuracy", () => {
    const res = evaluateAttempt({
      expectedWords: "alpha bravo charlie delta echo",
      typedText: "axxxx bxxxx cxxxx dxxxx exxxx",
      durationSec: 30,
      minAccuracy: 80,
      startedAt: baseStart,
      submittedAt: new Date(baseStart.getTime() + 30_100),
      eventEndsAt: new Date(baseStart.getTime() + 120_000),
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.metrics.accuracy).toBeLessThan(80);
      expect(res.metrics.qualifiesForLeaderboard).toBe(false);
    }
  });

  it("computes consistency cleanly from WPM buckets", () => {
    expect(computeConsistency([100, 100, 100])).toBe(100);
    expect(computeConsistency([50, 100, 150])).toBeLessThan(80);
  });
});
