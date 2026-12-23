import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, getOrCreateCurrentEvent } from "@/db";
import { attempts, participants } from "@/db/schema";
import { verifyParticipantSession } from "@/lib/auth";
import { generateTypingWords } from "@/lib/words/generator";

export async function POST() {
  try {
    const now = new Date();
    const event = await getOrCreateCurrentEvent(now);
    const session = await verifyParticipantSession();

    if (!session || session.eventId !== event.id) {
      return NextResponse.json(
        { error: "Silakan bergabung sebagai peserta terlebih dahulu." },
        { status: 401 }
      );
    }

    if (event.status !== "ACTIVE" || !event.endsAt) {
      return NextResponse.json(
        {
          code: "EVENT_NOT_ACTIVE",
          error:
            event.status === "LOBBY"
              ? "Event belum dimulai oleh Admin."
              : event.status === "PAUSED"
                ? "Event sedang dijeda oleh Admin."
                : "Waktu event telah berakhir.",
        },
        { status: 409 }
      );
    }

    const remainingMs = event.endsAt.getTime() - now.getTime();
    const requiredMs = event.testDurationSec * 1000;
    if (remainingMs < requiredMs) {
      return NextResponse.json(
        {
          code: "INSUFFICIENT_EVENT_TIME",
          error: `Sisa waktu event (${Math.max(0, Math.floor(remainingMs / 1000))}d) kurang dari durasi test (${event.testDurationSec}d). Hard Cutoff mencegah percobaan baru.`,
        },
        { status: 409 }
      );
    }

    const pRows = await db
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

    const participant = pRows[0];
    if (!participant) {
      return NextResponse.json(
        { error: "Sesi peserta tidak ditemukan pada event aktif." },
        { status: 401 }
      );
    }

    if (participant.isDisqualified) {
      return NextResponse.json(
        { error: "Akun peserta Anda telah didiskualifikasi oleh Admin." },
        { status: 403 }
      );
    }

    if (event.maxAttempts !== null) {
      const completedRows = await db
        .select({ id: attempts.id })
        .from(attempts)
        .where(
          and(
            eq(attempts.eventId, event.id),
            eq(attempts.participantId, participant.id),
            eq(attempts.status, "COMPLETED"),
            eq(attempts.isDeleted, false)
          )
        );

      if (completedRows.length >= event.maxAttempts) {
        return NextResponse.json(
          {
            code: "MAX_ATTEMPTS_REACHED",
            error: `Batas maksimal percobaan (${event.maxAttempts}x) telah tercapai.`,
          },
          { status: 409 }
        );
      }
    }

    // Cancel any previous unsubmitted attempt by this participant
    await db
      .update(attempts)
      .set({ status: "CANCELLED" })
      .where(
        and(
          eq(attempts.eventId, event.id),
          eq(attempts.participantId, participant.id),
          eq(attempts.status, "IN_PROGRESS")
        )
      );

    const seed = event.sameSeedForAll
      ? event.wordSeed
      : Math.floor(Math.random() * 1_000_000_000);

    const words = generateTypingWords({
      language: event.language,
      textMode: event.textMode,
      durationSec: event.testDurationSec,
      customText: event.customText,
      includePunctuation: event.includePunctuation,
      includeNumbers: event.includeNumbers,
      seed,
    });

    const [created] = await db
      .insert(attempts)
      .values({
        eventId: event.id,
        participantId: participant.id,
        status: "IN_PROGRESS",
        expectedWords: words.join(" "),
        durationSec: event.testDurationSec,
        startedAt: now,
      })
      .returning();

    return NextResponse.json({
      attemptId: created.id,
      words,
      durationSec: created.durationSec,
      startedAt: created.startedAt.toISOString(),
      eventEndsAt: event.endsAt.toISOString(),
      serverNow: now.getTime(),
    });
  } catch (err) {
    console.error("POST /api/attempts/start error:", err);
    return NextResponse.json(
      { error: "Gagal memulai percobaan typing test." },
      { status: 500 }
    );
  }
}
