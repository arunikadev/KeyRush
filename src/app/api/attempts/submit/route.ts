import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, getOrCreateCurrentEvent } from "@/db";
import { attempts, participants } from "@/db/schema";
import { verifyParticipantSession } from "@/lib/auth";
import { evaluateAttempt } from "@/lib/scoring";
import { submitAttemptSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const now = new Date();
    const body = await request.json();
    const parsed = submitAttemptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Payload submit tidak valid." },
        { status: 400 }
      );
    }

    const event = await getOrCreateCurrentEvent(now);
    const session = await verifyParticipantSession();
    if (!session || session.eventId !== event.id) {
      return NextResponse.json(
        { error: "Sesi peserta tidak valid." },
        { status: 401 }
      );
    }

    const [participant] = await db
      .select({
        id: participants.id,
        isDisqualified: participants.isDisqualified,
      })
      .from(participants)
      .where(
        and(
          eq(participants.id, session.participantId),
          eq(participants.eventId, event.id)
        )
      )
      .limit(1);

    if (!participant || participant.isDisqualified) {
      return NextResponse.json(
        { error: "Peserta tidak valid atau telah didiskualifikasi." },
        { status: 403 }
      );
    }

    const [attempt] = await db
      .select()
      .from(attempts)
      .where(
        and(
          eq(attempts.id, parsed.data.attemptId),
          eq(attempts.eventId, event.id),
          eq(attempts.participantId, participant.id)
        )
      )
      .limit(1);

    if (!attempt) {
      return NextResponse.json(
        { error: "Percobaan tidak ditemukan." },
        { status: 404 }
      );
    }

    if (attempt.status !== "IN_PROGRESS") {
      return NextResponse.json(
        { error: "Percobaan ini sudah selesai atau dibatalkan." },
        { status: 409 }
      );
    }

    // Check previous personal best before saving this attempt
    const prevAttempts = await db
      .select({
        netWpm: attempts.netWpm,
        qualifiesForLeaderboard: attempts.qualifiesForLeaderboard,
      })
      .from(attempts)
      .where(
        and(
          eq(attempts.eventId, event.id),
          eq(attempts.participantId, participant.id),
          eq(attempts.status, "COMPLETED"),
          eq(attempts.isDeleted, false)
        )
      );
    const prevBestWpm = prevAttempts
      .filter((a) => a.qualifiesForLeaderboard)
      .reduce((max, a) => Math.max(max, a.netWpm), 0);

    // If Admin manually ended or paused event before submit
    if (event.status === "PAUSED") {
      return NextResponse.json(
        { code: "EVENT_PAUSED", error: "Event sedang dijeda oleh Admin." },
        { status: 409 }
      );
    }
    if (
      event.status === "ENDED" &&
      event.endsAt &&
      now.getTime() > event.endsAt.getTime() + 1500
    ) {
      await db
        .update(attempts)
        .set({ status: "EXPIRED" })
        .where(eq(attempts.id, attempt.id));
      return NextResponse.json(
        {
          code: "EVENT_ENDED",
          error: "Waktu event telah habis (Hard Cutoff). Percobaan dibatalkan.",
        },
        { status: 409 }
      );
    }
    if (event.status === "REVEALED" || event.status === "LOBBY") {
      await db
        .update(attempts)
        .set({ status: "EXPIRED" })
        .where(eq(attempts.id, attempt.id));
      return NextResponse.json(
        { code: "EVENT_ENDED", error: "Event tidak lagi menerima percobaan." },
        { status: 409 }
      );
    }

    const evaluation = evaluateAttempt({
      expectedWords: attempt.expectedWords,
      typedText: parsed.data.typedText,
      durationSec: attempt.durationSec,
      keystrokesTotal: parsed.data.keystrokesTotal,
      keystrokesCorrect: parsed.data.keystrokesCorrect,
      wpmBuckets: parsed.data.wpmBuckets,
      minAccuracy: event.minAccuracy,
      startedAt: attempt.startedAt,
      submittedAt: now,
      eventEndsAt: event.endsAt,
    });

    if (!evaluation.ok) {
      if (evaluation.code === "EVENT_ENDED" || evaluation.code === "ATTEMPT_TIMEOUT") {
        await db
          .update(attempts)
          .set({ status: "EXPIRED" })
          .where(eq(attempts.id, attempt.id));
      }
      return NextResponse.json(
        { code: evaluation.code, error: evaluation.message },
        { status: evaluation.code === "EVENT_ENDED" ? 409 : 400 }
      );
    }

    const m = evaluation.metrics;
    const [saved] = await db
      .update(attempts)
      .set({
        status: "COMPLETED",
        typedText: parsed.data.typedText,
        submittedAt: now,
        netWpm: m.netWpm,
        rawWpm: m.rawWpm,
        accuracy: m.accuracy,
        consistency: m.consistency,
        correctChars: m.correctChars,
        incorrectChars: m.incorrectChars,
        extraChars: m.extraChars,
        missedChars: m.missedChars,
        qualifiesForLeaderboard: m.qualifiesForLeaderboard,
        isSuspicious: m.isSuspicious,
        suspiciousReason: m.suspiciousReason,
      })
      .where(eq(attempts.id, attempt.id))
      .returning();

    const isNewPersonalBest =
      m.qualifiesForLeaderboard && m.netWpm > prevBestWpm;

    return NextResponse.json({
      attempt: {
        id: saved.id,
        netWpm: saved.netWpm,
        rawWpm: saved.rawWpm,
        accuracy: saved.accuracy,
        consistency: saved.consistency,
        correctChars: saved.correctChars,
        incorrectChars: saved.incorrectChars,
        extraChars: saved.extraChars,
        missedChars: saved.missedChars,
        qualifiesForLeaderboard: saved.qualifiesForLeaderboard,
        minAccuracy: event.minAccuracy,
        isSuspicious: saved.isSuspicious,
        isNewPersonalBest,
        submittedAt: saved.submittedAt!.toISOString(),
      },
    });
  } catch (err) {
    console.error("POST /api/attempts/submit error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan skor percobaan." },
      { status: 500 }
    );
  }
}
