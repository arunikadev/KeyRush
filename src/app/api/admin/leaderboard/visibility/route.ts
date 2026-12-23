import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, getOrCreateCurrentEvent } from "@/db";
import { events } from "@/db/schema";
import { verifyAdminSession } from "@/lib/auth";
import { computeEffectiveVisibility } from "@/lib/visibility";
import { updateVisibilitySchema } from "@/lib/validation";

export async function PATCH(request: Request) {
  const isAdmin = await verifyAdminSession();
  if (!isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = updateVisibilitySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Pengaturan visibilitas tidak valid." },
        { status: 400 }
      );
    }

    const now = new Date();
    const current = await getOrCreateCurrentEvent(now);
    const data = parsed.data;

    const patch: Record<string, unknown> = { updatedAt: now };

    if (data.leaderboardMode !== undefined) {
      patch.leaderboardMode = data.leaderboardMode;
      if (data.leaderboardMode === "FROZEN") {
        // Freeze at the exact moment admin activates FROZEN (preserve existing frozenAt if already frozen)
        patch.frozenAt = current.frozenAt ?? now;
      } else if (data.leaderboardMode === "VISIBLE") {
        patch.frozenAt = null;
      }
    }

    if (data.autoHideEnabled !== undefined) {
      patch.autoHideEnabled = data.autoHideEnabled;
    }
    if (data.autoHideMinutes !== undefined) {
      patch.autoHideMinutes = data.autoHideMinutes;
    }
    if (data.autoHideTargetMode !== undefined) {
      patch.autoHideTargetMode = data.autoHideTargetMode;
    }

    const [updated] = await db
      .update(events)
      .set(patch)
      .where(eq(events.id, current.id))
      .returning();

    const vis = computeEffectiveVisibility(updated, now);

    return NextResponse.json({
      serverNow: now.getTime(),
      leaderboardMode: updated.leaderboardMode,
      frozenAt: updated.frozenAt ? updated.frozenAt.toISOString() : null,
      autoHideEnabled: updated.autoHideEnabled,
      autoHideMinutes: updated.autoHideMinutes,
      autoHideTargetMode: updated.autoHideTargetMode,
      effectiveVisibility: vis.effectiveVisibility,
      effectiveFrozenAt: vis.effectiveFrozenAt
        ? vis.effectiveFrozenAt.toISOString()
        : null,
      triggeredByAuto: vis.triggeredByAuto,
    });
  } catch (err) {
    console.error("PATCH /api/admin/leaderboard/visibility error:", err);
    return NextResponse.json(
      { error: "Gagal mengubah visibilitas leaderboard." },
      { status: 500 }
    );
  }
}
