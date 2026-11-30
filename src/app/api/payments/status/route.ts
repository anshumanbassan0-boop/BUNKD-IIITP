import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getAuthContext, resolveSemesterId } from "@/lib/server-helpers";

export async function GET(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const profile = ctx.profile;
  const currentSemNum = profile?.current_semester_number ?? 1;
  const program = profile?.program ?? "B.Tech";

  const allSemesters = db
    .prepare("SELECT * FROM academic_semesters WHERE program = ? ORDER BY semester_number ASC")
    .all(program);

  const nextSemesterId = resolveSemesterId(program, Math.min(program === "M.Tech" ? 4 : 8, currentSemNum + 1));
  const nextSemester = db
    .prepare("SELECT * FROM academic_semesters WHERE id = ?")
    .get(nextSemesterId);

  const paymentHistory = db
    .prepare(
      `SELECT p.*, s.name as semester_name, s.start_date, s.end_date
       FROM payments p
       LEFT JOIN academic_semesters s ON s.id = p.semester_id
       WHERE p.student_id = ?
       ORDER BY p.submitted_at DESC`
    )
    .all(ctx.user.id);

  return NextResponse.json({
    studentName: profile?.full_name || ctx.user.email,
    studentEmail: ctx.user.email,
    misNumber: profile?.mis_number || "",
    program,
    currentSemester: ctx.currentSemester,
    nextSemester: nextSemester || null,
    accessStatus: ctx.accessStatus,
    hasActiveAccess: ctx.hasActiveAccess,
    latestPayment: ctx.latestPayment,
    accessRecord: ctx.accessRecord,
    accessPricePaise: ctx.accessPricePaise,
    accessPriceInr: ctx.accessPriceInr,
    allSemesters,
    paymentHistory,
  });
}
