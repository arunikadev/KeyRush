import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, getOrCreateCurrentEvent } from "@/db";
import { participants } from "@/db/schema";
import {
  buildCookieOptions,
  PARTICIPANT_COOKIE,
  signParticipantToken,
} from "@/lib/auth";
import { joinParticipantSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = joinParticipantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data peserta tidak valid." },
        { status: 400 }
      );
    }

    const event = await getOrCreateCurrentEvent();
    const { displayName, identifier, pinCode } = parsed.data;

    if (event.pinCode && event.pinCode.trim().length > 0) {
      if ((pinCode ?? "").trim() !== event.pinCode.trim()) {
        return NextResponse.json(
          { error: "Kode PIN event salah. Periksa kembali PIN dari Admin." },
          { status: 403 }
        );
      }
    }

    const normalizedName = displayName.trim().toLowerCase().replace(/\s+/g, " ");
    const existing = await db
      .select({ id: participants.id })
      .from(participants)
      .where(
        and(
          eq(participants.eventId, event.id),
          eq(participants.normalizedName, normalizedName)
        )
      )
      .limit(1);

    if (existing[0]) {
      return NextResponse.json(
        {
          error:
            "Nama sudah digunakan di sesi ini. Tambahkan inisial atau NIM agar unik.",
        },
        { status: 409 }
      );
    }

    const [created] = await db
      .insert(participants)
      .values({
        eventId: event.id,
        displayName: displayName.trim(),
        normalizedName,
        identifier: identifier?.trim() ? identifier.trim() : null,
      })
      .returning();

    const token = await signParticipantToken({
      participantId: created.id,
      eventId: event.id,
      displayName: created.displayName,
    });

    const response = NextResponse.json({
      participant: {
        id: created.id,
        displayName: created.displayName,
        identifier: created.identifier,
        isDisqualified: created.isDisqualified,
      },
    });
    response.cookies.set(PARTICIPANT_COOKIE, token, buildCookieOptions());
    return response;
  } catch (err) {
    console.error("POST /api/participants/join error:", err);
    return NextResponse.json(
      { error: "Gagal bergabung ke arena. Coba lagi." },
      { status: 500 }
    );
  }
}
