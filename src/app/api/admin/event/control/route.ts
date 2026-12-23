import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, getOrCreateCurrentEvent } from "@/db";
import { events } from "@/db/schema";
import { verifyAdminSession } from "@/lib/auth";
import { computeEffectiveVisibility } from "@/lib/visibility";
import { eventControlSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const isAdmin = await verifyAdminSession();
  if (!isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = eventControlSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Aksi kontrol tidak valid." },
        { status: 400 }
      );
    }

    const now = new Date();
    const current = await getOrCreateCurrentEvent(now);
    const { action, deltaSec } = parsed.data;
    let updated = current;

    switch (action) {
      case "START": {
        const endsAt = new Date(
          now.getTime() + current.eventDurationSec * 1000
        );
        const [row] = await db
          .update(events)
          .set({
            status: "ACTIVE",
            startedAt: now,
            endsAt,
            pausedRemainingMs: null,
            updatedAt: now,
          })
          .where(eq(events.id, current.id))
          .returning();
        updated = row;
        break;
      }

      case "PAUSE": {
        if (current.status !== "ACTIVE" || !current.endsAt) {
          return NextResponse.json(
            { error: "Hanya event yang sedang ACTIVE yang bisa dijeda." },
            { status: 409 }
          );
        }
        const remainingMs = Math.max(
          0,
          current.endsAt.getTime() - now.getTime()
        );
        const [row] = await db
          .update(events)
          .set({
            status: "PAUSED",
            pausedRemainingMs: remainingMs,
            updatedAt: now,
          })
          .where(eq(events.id, current.id))
          .returning();
        updated = row;
        break;
      }

      case "RESUME": {
        if (current.status !== "PAUSED") {
          return NextResponse.json(
            { error: "Event tidak sedang dalam keadaan PAUSED." },
            { status: 409 }
          );
        }
        const remainingMs = current.pausedRemainingMs ?? 60_000;
        const endsAt = new Date(now.getTime() + remainingMs);
        const [row] = await db
          .update(events)
          .set({
            status: "ACTIVE",
            endsAt,
            pausedRemainingMs: null,
            updatedAt: now,
          })
          .where(eq(events.id, current.id))
          .returning();
        updated = row;
        break;
      }

      case "EXTEND": {
        const addSec = deltaSec ?? 60;
        if (current.status === "ACTIVE" && current.endsAt) {
          const newEndsAt = new Date(current.endsAt.getTime() + addSec * 1000);
          const [row] = await db
            .update(events)
            .set({
              endsAt: newEndsAt,
              eventDurationSec: current.eventDurationSec + addSec,
              updatedAt: now,
            })
            .where(eq(events.id, current.id))
            .returning();
          updated = row;
        } else if (current.status === "PAUSED") {
          const newRemaining =
            (current.pausedRemainingMs ?? 0) + addSec * 1000;
          const [row] = await db
            .update(events)
            .set({
              pausedRemainingMs: newRemaining,
              eventDurationSec: current.eventDurationSec + addSec,
              updatedAt: now,
            })
            .where(eq(events.id, current.id))
            .returning();
          updated = row;
        } else {
          const [row] = await db
            .update(events)
            .set({
              eventDurationSec: current.eventDurationSec + addSec,
              updatedAt: now,
            })
            .where(eq(events.id, current.id))
            .returning();
          updated = row;
        }
        break;
      }

      case "END": {
        const [row] = await db
          .update(events)
          .set({
            status: "ENDED",
            endsAt: now,
            pausedRemainingMs: null,
            updatedAt: now,
          })
          .where(eq(events.id, current.id))
          .returning();
        updated = row;
        break;
      }

      case "REVEAL": {
        const [row] = await db
          .update(events)
          .set({
            status: "REVEALED",
            leaderboardMode: "VISIBLE",
            endsAt: current.endsAt ?? now,
            pausedRemainingMs: null,
            updatedAt: now,
          })
          .where(eq(events.id, current.id))
          .returning();
        updated = row;
        break;
      }

      case "RESET_NEW_SESSION": {
        await db
          .update(events)
          .set({ isCurrent: false, updatedAt: now })
          .where(eq(events.isCurrent, true));

        const [created] = await db
          .insert(events)
          .values({
            isCurrent: true,
            title: current.title,
            pinCode: current.pinCode,
            status: "LOBBY",
            eventDurationSec: current.eventDurationSec,
            testDurationSec: current.testDurationSec,
            language: current.language,
            textMode: current.textMode,
            customText: current.customText,
            includePunctuation: current.includePunctuation,
            includeNumbers: current.includeNumbers,
            sameSeedForAll: current.sameSeedForAll,
            wordSeed: Math.floor(1000 + Math.random() * 90000),
            minAccuracy: current.minAccuracy,
            maxAttempts: current.maxAttempts,
            leaderboardMode: "VISIBLE",
            frozenAt: null,
            autoHideEnabled: current.autoHideEnabled,
            autoHideMinutes: current.autoHideMinutes,
            autoHideTargetMode: current.autoHideTargetMode,
          })
          .returning();
        updated = created;
        break;
      }
    }

    const vis = computeEffectiveVisibility(updated, now);

    return NextResponse.json({
      serverNow: now.getTime(),
      event: {
        ...updated,
        startedAt: updated.startedAt ? updated.startedAt.toISOString() : null,
        endsAt: updated.endsAt ? updated.endsAt.toISOString() : null,
        frozenAt: updated.frozenAt ? updated.frozenAt.toISOString() : null,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
        effectiveVisibility: vis.effectiveVisibility,
        effectiveFrozenAt: vis.effectiveFrozenAt
          ? vis.effectiveFrozenAt.toISOString()
          : null,
        triggeredByAuto: vis.triggeredByAuto,
      },
    });
  } catch (err) {
    console.error("POST /api/admin/event/control error:", err);
    return NextResponse.json(
      { error: "Gagal mengubah status sesi event." },
      { status: 500 }
    );
  }
}
