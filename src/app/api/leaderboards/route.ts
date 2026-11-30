import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getAuthContext } from "@/lib/server-helpers";
import { round2 } from "@/lib/attendance-engine";

export async function GET(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.hasActiveAccess) return NextResponse.json({ error: "Payment required" }, { status: 402 });

  const db = getDb();
  const mode = req.nextUrl.searchParams.get("mode") || "OVERALL"; // OVERALL | SUBJECT | SECTION | YEAR | WEEKLY
  const subjectFilter = req.nextUrl.searchParams.get("subject") || "DAA";
  const sectionFilter = req.nextUrl.searchParams.get("sectionId") || ctx.profile?.section_id || "";
  const yearFilter = req.nextUrl.searchParams.get("year") || ctx.profile?.academic_year_label || "";

  const minConductedRow = db
    .prepare("SELECT value FROM platform_settings WHERE key = 'leaderboard_min_conducted'")
    .get() as { value: string } | undefined;
  const minConducted = Math.max(1, Number(minConductedRow?.value ?? 5));

  const enabledRow = db
    .prepare("SELECT value FROM platform_settings WHERE key = 'leaderboard_enabled'")
    .get() as { value: string } | undefined;
  if (enabledRow?.value === "false") {
    return NextResponse.json({ enabled: false, entries: [], minConducted });
  }

  let whereClause = "u.is_suspended = 0 AND u.role = 'student' AND sp.leaderboard_opt_in = 1 AND ar.is_deleted = 0 AND ar.status IN ('ATTENDED', 'MISSED')";
  const params: Array<string | number> = [];

  if (mode === "SUBJECT") {
    whereClause += " AND ar.subject_code = ?";
    params.push(subjectFilter);
  } else if (mode === "SECTION" && sectionFilter) {
    whereClause += " AND sp.section_id = ?";
    params.push(sectionFilter);
  } else if (mode === "YEAR" && yearFilter) {
    whereClause += " AND sp.academic_year_label = ?";
    params.push(yearFilter);
  } else if (mode === "WEEKLY") {
    whereClause += " AND ar.session_date >= date('2026-11-21')";
  }

  const rows = db
    .prepare(
      `SELECT sp.user_id, sp.full_name, sp.username, sp.avatar_url, sp.academic_year_label,
              sp.branch_code, sp.section_id, sp.streak_days,
              sec.display_name as section_name,
              SUM(CASE WHEN ar.status = 'ATTENDED' THEN 1 ELSE 0 END) as attended,
              SUM(CASE WHEN ar.status = 'MISSED' THEN 1 ELSE 0 END) as missed,
              COUNT(*) as conducted
       FROM student_profiles sp
       JOIN users u ON u.id = sp.user_id
       JOIN attendance_records ar ON ar.user_id = sp.user_id AND ar.semester_number = sp.current_semester_number
       LEFT JOIN sections sec ON sec.id = sp.section_id
       WHERE ${whereClause}
       GROUP BY sp.user_id
       HAVING conducted >= ?`
    )
    .all(...params, minConducted) as Array<{
    user_id: string;
    full_name: string;
    username: string | null;
    avatar_url: string | null;
    academic_year_label: string;
    branch_code: string;
    section_id: string | null;
    section_name: string | null;
    streak_days: number;
    attended: number;
    missed: number;
    conducted: number;
  }>;

  // Never rank purely by volume — rank by exact attendance percentage, tie-broken fairly with shared rank!
  const sorted = rows
    .map((r) => ({
      userId: r.user_id,
      fullName: r.full_name,
      username: r.username,
      avatar: r.avatar_url || "⚡",
      year: r.academic_year_label,
      branch: r.branch_code,
      sectionId: r.section_id,
      sectionName: r.section_name || r.section_id || "IIITP",
      streakDays: r.streak_days,
      attended: Number(r.attended),
      missed: Number(r.missed),
      conducted: Number(r.conducted),
      percentage: round2((Number(r.attended) * 100) / Number(r.conducted)),
      isCurrentUser: r.user_id === ctx.user.id,
    }))
    .sort((a, b) => b.percentage - a.percentage || b.streakDays - a.streakDays);

  // Fair tie ranking (standard competition ranking: 1, 1, 3)
  let prevPct = -1;
  let currentRank = 0;
  const ranked = sorted.map((item, idx) => {
    if (item.percentage !== prevPct) {
      currentRank = idx + 1;
      prevPct = item.percentage;
    }
    return {
      ...item,
      rank: currentRank,
      badge:
        item.percentage >= 95
          ? "Attendance King"
          : item.streakDays >= 7
          ? "Consistency Beast"
          : item.percentage >= 85
          ? "Academic Warrior"
          : "The Survivor",
    };
  });

  // Collect available subject codes for the subject filter
  const subjectCodes = db
    .prepare("SELECT DISTINCT code FROM subjects WHERE session_type = 'THEORY' ORDER BY code ASC")
    .all() as Array<{ code: string }>;

  return NextResponse.json({
    enabled: true,
    mode,
    minConducted,
    subjectCodes: subjectCodes.map((s) => s.code),
    entries: ranked,
    methodologyNote: `Friendly campus competition only (not official IIIT Pune certification). Requires at least ${minConducted} conducted classes; ties share identical rank. MIS numbers are never displayed.`,
  });
}
