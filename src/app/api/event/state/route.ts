import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db, getOrCreateCurrentEvent } from "@/db";
import { attempts, participants } from "@/db/schema";
import { verifyAdminSession, verifyParticipantSession } from "@/lib/auth";
import { computeEffectiveVisibility } from "@/lib/visibility";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const now = new Date();
    const event = await getOrCreateCurrentEvent(now);
    const vis = computeEffectiveVisibility(event, now);
    const [participantSession, isAdmin] = await Promise.all([
      verifyParticipantSession(),
      verifyAdminSession(),
    ]);

    let participantData: {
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
    } | null = null;

    if (participantSession && participantSession.eventId === event.id) {
      const pRows = await db
        .select({
          id: participants.id,
          displayName: participants.displayName,
          identifier: participants.identifier,
          isDisqualified: participants.isDisqualified,
        })
        .from(participants)
        .where(
          and(
            eq(participants.id, participantSession.participantId),
            eq(participants.eventId, event.id)
          )
        )
        .limit(1);

      const p = pRows[0];
      if (p) {
        const myAttempts = await db
          .select({
            id: attempts.id,
            netWpm: attempts.netWpm,
            rawWpm: attempts.rawWpm,
            accuracy: attempts.accuracy,
            consistency: attempts.consistency,
            qualifiesForLeaderboard: attempts.qualifiesForLeaderboard,
            submittedAt: attempts.submittedAt,
          })
          .from(attempts)
          .where(
            and(
              eq(attempts.eventId, event.id),
              eq(attempts.participantId, p.id),
              eq(attempts.status, "COMPLETED"),
              eq(attempts.isDeleted, false)
            )
          )
          .orderBy(desc(attempts.submittedAt))
          .limit(20);

        const qualifying = myAttempts.filter((a) => a.qualifiesForLeaderboard);
        const bestWpm =
          qualifying.length > 0
            ? Math.max(...qualifying.map((a) => a.netWpm))
            : null;

        participantData = {
          id: p.id,
          displayName: p.displayName,
          identifier: p.identifier,
          isDisqualified: p.isDisqualified,
          attemptsCount: myAttempts.length,
          personalBestWpm: bestWpm,
          recentAttempts: myAttempts
            .filter((a) => a.submittedAt !== null)
            .map((a) => ({
              id: a.id,
              netWpm: a.netWpm,
              rawWpm: a.rawWpm,
              accuracy: a.accuracy,
              consistency: a.consistency,
              qualifiesForLeaderboard: a.qualifiesForLeaderboard,
              submittedAt: a.submittedAt!.toISOString(),
            })),
        };
      }
    }

    const totalParticipantsRows = await db
      .select({ id: participants.id })
      .from(participants)
      .where(
        and(
          eq(participants.eventId, event.id),
          eq(participants.isDisqualified, false)
        )
      );

    return NextResponse.json({
      serverNow: now.getTime(),
      isAdmin,
      event: {
        id: event.id,
        title: event.title,
        requiresPin: Boolean(event.pinCode && event.pinCode.length > 0),
        status: event.status,
        eventDurationSec: event.eventDurationSec,
        startedAt: event.startedAt ? event.startedAt.toISOString() : null,
        endsAt: event.endsAt ? event.endsAt.toISOString() : null,
        pausedRemainingMs: event.pausedRemainingMs,
        testDurationSec: event.testDurationSec,
        language: event.language,
        textMode: event.textMode,
        includePunctuation: event.includePunctuation,
        includeNumbers: event.includeNumbers,
        sameSeedForAll: event.sameSeedForAll,
        minAccuracy: event.minAccuracy,
        maxAttempts: event.maxAttempts,
        effectiveVisibility: vis.effectiveVisibility,
        effectiveFrozenAt: vis.effectiveFrozenAt
          ? vis.effectiveFrozenAt.toISOString()
          : null,
        triggeredByAuto: vis.triggeredByAuto,
        totalParticipants: totalParticipantsRows.length,
      },
      participant: participantData,
    });
  } catch (err) {
    console.error("GET /api/event/state error:", err);
    return NextResponse.json(
      { error: "Gagal memuat status event dari server." },
      { status: 500 }
    );
  }
}
