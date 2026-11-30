import { NextRequest, NextResponse } from "next/server";
import { getDb, uuid } from "@/lib/db";
import { getAuthContext, writeAuditLog } from "@/lib/server-helpers";

export async function GET(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const records = db
    .prepare("SELECT * FROM attendance_records WHERE user_id = ? AND is_deleted = 0")
    .all(ctx.user.id);
  const overrides = db
    .prepare("SELECT * FROM personal_timetable_overrides WHERE user_id = ?")
    .all(ctx.user.id);

  const backup = {
    app: "BUNK'D",
    exportedAt: new Date().toISOString(),
    semesterNumber: ctx.profile?.current_semester_number ?? 1,
    attendanceRecords: records,
    personalTimetableOverrides: overrides,
  };

  return new NextResponse(JSON.stringify(backup, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="bunkd-backup-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}

export async function POST(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as {
    app?: string;
    attendanceRecords?: Array<{
      semester_number: number;
      section_id: string;
      subject_code: string;
      session_type: "THEORY" | "LAB" | "TUTORIAL";
      session_date: string;
      session_slot?: string | null;
      session_key: string;
      status: "ATTENDED" | "MISSED" | "CANCELLED";
      note?: string | null;
    }>;
  } | null;

  if (!body || body.app !== "BUNK'D" || !Array.isArray(body.attendanceRecords)) {
    return NextResponse.json({ error: "Invalid BUNK'D backup file" }, { status: 400 });
  }

  const db = getDb();
  let restored = 0;
  const ins = db.prepare(
    `INSERT OR IGNORE INTO attendance_records
     (id, user_id, semester_number, section_id, subject_code, session_type, session_date, session_slot, session_key, status, source, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MANUAL', ?)`
  );

  for (const r of body.attendanceRecords.slice(0, 1000)) {
    const res = ins.run(
      uuid(),
      ctx.user.id,
      r.semester_number,
      r.section_id,
      r.subject_code,
      r.session_type,
      r.session_date,
      r.session_slot ?? null,
      r.session_key,
      r.status,
      r.note ?? "Restored from backup"
    );
    if (res.changes > 0) restored += 1;
  }

  writeAuditLog({
    actorUserId: ctx.user.id,
    action: "BACKUP_RESTORED",
    targetType: "attendance_record",
    details: { restored },
  });

  return NextResponse.json({ ok: true, restored });
}
