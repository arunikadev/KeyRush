import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE,
  buildCookieOptions,
  getAdminPassword,
  signAdminToken,
} from "@/lib/auth";
import { adminLoginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = adminLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Password wajib diisi." },
        { status: 400 }
      );
    }

    if (parsed.data.password !== getAdminPassword()) {
      return NextResponse.json(
        { error: "Password Admin salah." },
        { status: 401 }
      );
    }

    const token = await signAdminToken();
    const response = NextResponse.json({ ok: true });
    response.cookies.set(ADMIN_COOKIE, token, buildCookieOptions());
    return response;
  } catch (err) {
    console.error("POST /api/admin/login error:", err);
    return NextResponse.json({ error: "Login gagal." }, { status: 500 });
  }
}
