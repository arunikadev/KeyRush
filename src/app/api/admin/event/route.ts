import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, getOrCreateCurrentEvent } from "@/db";
import { events } from "@/db/schema";
import { verifyAdminSession } from "@/lib/auth";
import { computeEffectiveVisibility } from "@/lib/visibility";
import { updateEventConfigSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const isAdmin = await verifyAdminSession();
  if (!isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const event = await getOrCreateCurrentEvent(now);
  const vis = computeEffectiveVisibility(event, now);

  return NextResponse.json({
    serverNow: now.getTime(),
    event: {
      ...event,
      startedAt: event.startedAt ? event.startedAt.toISOString() : null,
      endsAt: event.endsAt ? event.endsAt.toISOString() : null,
      frozenAt: event.frozenAt ? event.frozenAt.toISOString() : null,
      createdAt: event.createdAt.toISOString(),
      updatedAt: event.updatedAt.toISOString(),
      effectiveVisibility: vis.effectiveVisibility,
      effectiveFrozenAt: vis.effectiveFrozenAt
        ? vis.effectiveFrozenAt.toISOString()
        : null,
      triggeredByAuto: vis.triggeredByAuto,
    },
  });
}

export async function PATCH(request: Request) {
  const isAdmin = await verifyAdminSession();
  if (!isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = updateEventConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Konfigurasi tidak valid." },
        { status: 400 }
      );
    }

    const now = new Date();
    const current = await getOrCreateCurrentEvent(now);
    const data = parsed.data;

    const patch: Record<string, unknown> = {
      updatedAt: now,
    };

    if (data.title !== undefined) patch.title = data.title;
    if (data.pinCode !== undefined) {
      patch.pinCode =
        data.pinCode && data.pinCode.trim().length > 0
          ? data.pinCode.trim()
          : null;
    }
    if (data.eventDurationSec !== undefined) {
      patch.eventDurationSec = data.eventDurationSec;
    }
    if (data.testDurationSec !== undefined) {
      patch.testDurationSec = data.testDurationSec;
    }
    if (data.language !== undefined) patch.language = data.language;
    if (data.textMode !== undefined) patch.textMode = data.textMode;
    if (data.customText !== undefined) patch.customText = data.customText;
    if (data.includePunctuation !== undefined) {
      patch.includePunctuation = data.includePunctuation;
    }
    if (data.includeNumbers !== undefined) {
      patch.includeNumbers = data.includeNumbers;
    }
    if (data.sameSeedForAll !== undefined) {
      patch.sameSeedForAll = data.sameSeedForAll;
    }
    if (data.wordSeed !== undefined) patch.wordSeed = data.wordSeed;
    if (data.minAccuracy !== undefined) patch.minAccuracy = data.minAccuracy;
    if (data.maxAttempts !== undefined) patch.maxAttempts = data.maxAttempts;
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
    console.error("PATCH /api/admin/event error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan konfigurasi event." },
      { status: 500 }
    );
  }
}
