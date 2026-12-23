import { NextResponse } from "next/server";
import { getOrCreateCurrentEvent } from "@/db";
import { verifyAdminSession } from "@/lib/auth";
import { fetchLeaderboardForEvent } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

function csvEscape(val: string | number | boolean | null): string {
  const str = val === null ? "" : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET() {
  const isAdmin = await verifyAdminSession();
  if (!isAdmin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const event = await getOrCreateCurrentEvent();
  const data = await fetchLeaderboardForEvent(event, { isAdmin: true });

  const header = [
    "Rank",
    "Display Name",
    "Identifier",
    "Net WPM",
    "Accuracy (%)",
    "Raw WPM",
    "Consistency (%)",
    "Attempts",
    "Achieved At",
    "Suspicious",
    "Disqualified",
  ];

  const rows = data.entries.map((entry) =>
    [
      entry.isDisqualified ? "DQ" : entry.rank,
      entry.displayName,
      entry.identifier ?? "",
      entry.netWpm,
      entry.accuracy,
      entry.rawWpm,
      entry.consistency,
      entry.attemptsCount,
      entry.achievedAt,
      entry.isSuspicious ? "YES" : "NO",
      entry.isDisqualified ? "YES" : "NO",
    ]
      .map(csvEscape)
      .join(",")
  );

  const csv = [header.join(","), ...rows].join("\n");
  const safeSlug = event.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="keyrush-${safeSlug || "leaderboard"}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
