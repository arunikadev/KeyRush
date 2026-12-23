import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { attempts } from "@/db/schema";
import { verifyAdminSession } from "@/lib/auth";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const isAdmin = await verifyAdminSession();
  if (!isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const [updated] = await db
      .update(attempts)
      .set({ isDeleted: true })
      .where(eq(attempts.id, id))
      .returning({ id: attempts.id });

    if (!updated) {
      return NextResponse.json(
        { error: "Attempt tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, id: updated.id });
  } catch (err) {
    console.error("DELETE /api/admin/attempts/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus attempt." },
      { status: 500 }
    );
  }
}
