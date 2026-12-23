import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { participants } from "@/db/schema";
import { verifyAdminSession } from "@/lib/auth";
import { moderateParticipantSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const isAdmin = await verifyAdminSession();
  if (!isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = moderateParticipantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Payload moderasi tidak valid." },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(participants)
      .set({ isDisqualified: parsed.data.isDisqualified })
      .where(eq(participants.id, id))
      .returning({
        id: participants.id,
        displayName: participants.displayName,
        isDisqualified: participants.isDisqualified,
      });

    if (!updated) {
      return NextResponse.json(
        { error: "Peserta tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({ participant: updated });
  } catch (err) {
    console.error("PATCH /api/admin/participants/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui status peserta." },
      { status: 500 }
    );
  }
}
