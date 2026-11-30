import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, uuid } from "@/lib/db";
import {
  computeStudentAttendance,
  evaluateAndUnlockAchievements,
  getAuthContext,
  writeAuditLog,
} from "@/lib/server-helpers";

export async function GET(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.hasActiveAccess) return NextResponse.json({ error: "Payment required" }, { status: 402 });

  const profile = ctx.profile;
  const semesterNumber = Number(
    req.nextUrl.searchParams.get("semester") || profile?.current_semester_number || 1
  );

  // Determine section for requested semester (current or archived)
  const sectionId =
    req.nextUrl.searchParams.get("sectionId") ||
    profile?.section_id ||
    "sem1-sec-a";

  const data = computeStudentAttendance({
    userId: ctx.user.id,
    semesterNumber,
    sectionId,
    thresholdPercent: ctx.thresholdPercent,
  });

  if (req.nextUrl.searchParams.get("format") === "csv") {
    const header = "Subject Code,Subject Name,Type,Attended,Missed,Cancelled,Total Conducted,Percentage,Safe Bunks,Recovery Needed";
    const rows = data.subjects.map((s) =>
      [
        s.subjectCode,
        `"${s.subjectName.replaceAll('"', '""')}"`,
        s.sessionType,
        s.stats.attended,
        s.stats.missed,
        s.stats.cancelled,
        s.stats.totalConducted,
        `${s.stats.percentage.toFixed(2)}%`,
        s.stats.safeBunksRemaining,
        s.stats.recoveryClassesNeeded,
      ].join(",")
    );
    return new NextResponse([header, ...rows].join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="bunkd-attendance-sem${semesterNumber}.csv"`,
      },
    });
  }

  // Also fetch historical semesters summary so student can inspect archived semesters
  const db = getDb();
  const semHistoryRows = db
    .prepare(
      `SELECT semester_number,
              SUM(CASE WHEN status = 'ATTENDED' THEN 1 ELSE 0 END) as attended,
              SUM(CASE WHEN status = 'MISSED' THEN 1 ELSE 0 END) as missed,
              SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled
       FROM attendance_records
       WHERE user_id = ? AND is_deleted = 0
       GROUP BY semester_number
       ORDER BY semester_number ASC`
    )
    .all(ctx.user.id) as Array<{
    semester_number: number;
    attended: number;
    missed: number;
    cancelled: number;
  }>;

  return NextResponse.json({
    semesterNumber,
    sectionId,
    thresholdPercent: ctx.thresholdPercent,
    combineTheoryAndLab: ctx.combineTheoryAndLab,
    ...data,
    semesterArchives: semHistoryRows,
  });
}

const markSchema = z.object({
  subjectCode: z.string().min(1).max(24),
  sessionType: z.enum(["THEORY", "LAB", "TUTORIAL"]).default("THEORY"),
  status: z.enum(["ATTENDED", "MISSED", "CANCELLED"]),
  sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sessionSlot: z.string().max(40).optional(),
  sessionKey: z.string().max(80).optional(),
  semesterNumber: z.number().int().min(1).max(8).optional(),
  note: z.string().max(200).optional(),
  bulkAdjust: z
    .object({
      attended: z.number().int().min(0).max(300),
      missed: z.number().int().min(0).max(300),
      reason: z.string().max(150).optional(),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.hasActiveAccess) return NextResponse.json({ error: "Payment required" }, { status: 402 });

  const body = await req.json().catch(() => ({}));
  const parsed = markSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid attendance payload" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = getDb();
  const profile = ctx.profile;
  const semesterNumber = d.semesterNumber ?? profile?.current_semester_number ?? 1;
  const sectionId = profile?.section_id || "sem1-sec-a";
  const today = d.sessionDate || new Date().toISOString().slice(0, 10);

  // Bulk correction flow: resets active records for this subject/type & inserts clean counts with audit trail
  if (d.bulkAdjust) {
    db.prepare(
      `UPDATE attendance_records SET is_deleted = 1, updated_at = datetime('now')
       WHERE user_id = ? AND semester_number = ? AND subject_code = ? AND session_type = ? AND is_deleted = 0`
    ).run(ctx.user.id, semesterNumber, d.subjectCode, d.sessionType);

    const ins = db.prepare(
      `INSERT INTO attendance_records (id, user_id, semester_number, section_id, subject_code, session_type, session_date, session_slot, session_key, status, source, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BULK_CORRECTION', ?)`
    );
    const batchTag = Date.now();
    for (let i = 1; i <= d.bulkAdjust.attended; i++) {
      ins.run(
        uuid(),
        ctx.user.id,
        semesterNumber,
        sectionId,
        d.subjectCode,
        d.sessionType,
        today,
        `bulk-${i}`,
        `bulk-${batchTag}-a-${i}`,
        "ATTENDED",
        d.bulkAdjust.reason || "Bulk correction"
      );
    }
    for (let j = 1; j <= d.bulkAdjust.missed; j++) {
      ins.run(
        uuid(),
        ctx.user.id,
        semesterNumber,
        sectionId,
        d.subjectCode,
        d.sessionType,
        today,
        `bulk-m-${j}`,
        `bulk-${batchTag}-m-${j}`,
        "MISSED",
        d.bulkAdjust.reason || "Bulk correction"
      );
    }

    db.prepare(
      `INSERT INTO attendance_corrections (id, user_id, subject_code, action, new_status, reason)
       VALUES (?, ?, ?, 'BULK_ADJUST', ?, ?)`
    ).run(
      uuid(),
      ctx.user.id,
      d.subjectCode,
      `A:${d.bulkAdjust.attended}/M:${d.bulkAdjust.missed}`,
      d.bulkAdjust.reason || "Manual bulk correction"
    );

    const unlocked = evaluateAndUnlockAchievements({
      userId: ctx.user.id,
      semesterNumber,
      sectionId,
      thresholdPercent: ctx.thresholdPercent,
    });

    return NextResponse.json({ ok: true, unlocked });
  }

  const sessionKey =
    d.sessionKey || `manual-${today}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  // Prevent duplicate records for the same student + subject + session_key
  const existing = db
    .prepare(
      `SELECT id, status FROM attendance_records
       WHERE user_id = ? AND semester_number = ? AND subject_code = ? AND session_type = ? AND session_key = ? AND is_deleted = 0`
    )
    .get(ctx.user.id, semesterNumber, d.subjectCode, d.sessionType, sessionKey) as
    | { id: string; status: string }
    | undefined;

  if (existing) {
    return NextResponse.json(
      { error: "Duplicate attendance record for this class session.", existingId: existing.id },
      { status: 409 }
    );
  }

  const recordId = uuid();
  db.prepare(
    `INSERT INTO attendance_records (id, user_id, semester_number, section_id, subject_code, session_type, session_date, session_slot, session_key, status, source, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    recordId,
    ctx.user.id,
    semesterNumber,
    sectionId,
    d.subjectCode,
    d.sessionType,
    today,
    d.sessionSlot || null,
    sessionKey,
    d.status,
    d.sessionSlot ? "TIMETABLE" : "MANUAL",
    d.note || null
  );

  db.prepare(
    `INSERT INTO attendance_corrections (id, record_id, user_id, subject_code, action, new_status, reason)
     VALUES (?, ?, ?, ?, 'CREATE', ?, ?)`
  ).run(uuid(), recordId, ctx.user.id, d.subjectCode, d.status, d.note || "Marked by student");

  // Update streak when marking ATTENDED
  if (d.status === "ATTENDED" && profile) {
    const lastDate = profile.last_streak_date;
    let nextStreak = profile.streak_days || 0;
    if (lastDate !== today) {
      nextStreak = nextStreak + 1;
      db.prepare("UPDATE student_profiles SET streak_days = ?, last_streak_date = ? WHERE user_id = ?").run(
        nextStreak,
        today,
        ctx.user.id
      );
    }
  }

  const summary = computeStudentAttendance({
    userId: ctx.user.id,
    semesterNumber,
    sectionId,
    thresholdPercent: ctx.thresholdPercent,
  });

  // Smart risk alert if subject dropped below threshold
  const subjSummary = summary.subjects.find(
    (s) => s.subjectCode === d.subjectCode && s.sessionType === d.sessionType
  );
  if (
    d.status === "MISSED" &&
    subjSummary &&
    subjSummary.stats.totalConducted >= 3 &&
    subjSummary.stats.percentage < ctx.thresholdPercent
  ) {
    db.prepare(
      `INSERT INTO notifications (id, user_id, title, body, category)
       VALUES (?, ?, ?, ?, 'RISK_ALERT')`
    ).run(
      uuid(),
      ctx.user.id,
      `Risk Alert: ${d.subjectCode}`,
      `Your ${d.subjectCode} attendance dropped to ${subjSummary.stats.percentage.toFixed(2)}%. Attend next ${subjSummary.stats.recoveryClassesNeeded} classes to recover.`
    );
  }

  const unlocked = evaluateAndUnlockAchievements({
    userId: ctx.user.id,
    semesterNumber,
    sectionId,
    thresholdPercent: ctx.thresholdPercent,
  });

  writeAuditLog({
    actorUserId: ctx.user.id,
    action: "ATTENDANCE_MARKED",
    targetType: "attendance_record",
    targetId: recordId,
    details: { subjectCode: d.subjectCode, status: d.status },
  });

  return NextResponse.json({
    ok: true,
    recordId,
    unlocked,
    subject: subjSummary ?? null,
    overall: summary.overall,
  });
}

const patchSchema = z.object({
  recordId: z.string().min(4),
  action: z.enum(["UNDO", "EDIT"]),
  newStatus: z.enum(["ATTENDED", "MISSED", "CANCELLED"]).optional(),
  reason: z.string().max(150).optional(),
});

export async function PATCH(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.hasActiveAccess) return NextResponse.json({ error: "Payment required" }, { status: 402 });

  const body = await req.json().catch(() => ({}));
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid correction payload" }, { status: 400 });
  }

  const d = parsed.data;
  const db = getDb();

  // Strictly enforce ownership: student can only modify their own records
  const rec = db
    .prepare("SELECT * FROM attendance_records WHERE id = ? AND user_id = ? AND is_deleted = 0")
    .get(d.recordId, ctx.user.id) as
    | { id: string; subject_code: string; status: string }
    | undefined;

  if (!rec) {
    return NextResponse.json({ error: "Attendance record not found" }, { status: 404 });
  }

  if (d.action === "UNDO") {
    db.prepare("UPDATE attendance_records SET is_deleted = 1, updated_at = datetime('now') WHERE id = ?").run(
      rec.id
    );
    db.prepare(
      `INSERT INTO attendance_corrections (id, record_id, user_id, subject_code, action, previous_status, new_status, reason)
       VALUES (?, ?, ?, ?, 'UNDO', ?, 'DELETED', ?)`
    ).run(uuid(), rec.id, ctx.user.id, rec.subject_code, rec.status, d.reason || "Undone by student");
  } else if (d.action === "EDIT" && d.newStatus) {
    db.prepare("UPDATE attendance_records SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
      d.newStatus,
      rec.id
    );
    db.prepare(
      `INSERT INTO attendance_corrections (id, record_id, user_id, subject_code, action, previous_status, new_status, reason)
       VALUES (?, ?, ?, ?, 'EDIT', ?, ?, ?)`
    ).run(uuid(), rec.id, ctx.user.id, rec.subject_code, rec.status, d.newStatus, d.reason || "Edited by student");
  }

  return NextResponse.json({ ok: true });
}
