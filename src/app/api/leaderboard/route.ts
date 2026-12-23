import { NextResponse } from "next/server";
import { getOrCreateCurrentEvent } from "@/db";
import { verifyAdminSession, verifyParticipantSession } from "@/lib/auth";
import { fetchLeaderboardForEvent } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const now = new Date();
    const url = new URL(request.url);
    const scopeParam = url.searchParams.get("scope");

    const event = await getOrCreateCurrentEvent(now);
    const [hasAdminCookie, participantSession] = await Promise.all([
      verifyAdminSession(),
      verifyParticipantSession(),
    ]);

    // Projector (/display) and Arena (/) explicitly pass scope=public so even if
    // the organizer has Admin logged in on the same browser, / and /display show
    // the exact public Frozen/Hidden experience. Admin dashboard passes scope=admin.
    const isAdminView = scopeParam === "admin" && hasAdminCookie;

    const payload = await fetchLeaderboardForEvent(event, {
      isAdmin: isAdminView,
      viewerParticipantId:
        participantSession?.eventId === event.id
          ? participantSession.participantId
          : null,
      now,
    });

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (err) {
    console.error("GET /api/leaderboard error:", err);
    return NextResponse.json(
      { error: "Gagal memuat leaderboard." },
      { status: 500 }
    );
  }
}
