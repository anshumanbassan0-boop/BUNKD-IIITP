import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, uuid } from "@/lib/db";
import { getAuthContext, writeAuditLog } from "@/lib/server-helpers";

export async function GET(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.hasActiveAccess) return NextResponse.json({ error: "Payment required" }, { status: 402 });

  const db = getDb();
  const profile = ctx.profile;
  const semesterParam = Number(req.nextUrl.searchParams.get("semester") || profile?.current_semester_number || 1);
  const sectionParam = req.nextUrl.searchParams.get("sectionId") || profile?.section_id || "sem1-sec-a";
  const labGroupParam = req.nextUrl.searchParams.get("labGroup") ?? profile?.lab_group_code ?? null;
  const modeParam = req.nextUrl.searchParams.get("mode"); // optional override preview

  const version = db
    .prepare("SELECT * FROM timetable_versions WHERE is_active = 1 ORDER BY created_at DESC LIMIT 1")
    .get() as
    | { id: string; version_tag: string; title: string; effective_date: string; source_pdf: string | null }
    | undefined;

  const section = db.prepare("SELECT * FROM sections WHERE id = ?").get(sectionParam) as
    | Record<string, unknown>
    | undefined;

  const officialRows = version
    ? (db
        .prepare(
          `SELECT te.*, s.color_hex
           FROM timetable_entries te
           LEFT JOIN subjects s ON s.section_id = te.section_id AND s.code = te.subject_code
           WHERE te.version_id = ? AND te.section_id = ?
             AND (te.lab_group_code IS NULL OR te.lab_group_code = ?)
           ORDER BY
             CASE te.day_of_week WHEN 'Mon' THEN 1 WHEN 'Tue' THEN 2 WHEN 'Wed' THEN 3 WHEN 'Thu' THEN 4 WHEN 'Fri' THEN 5 WHEN 'Sat' THEN 6 ELSE 7 END,
             te.start_time ASC`
        )
        .all(version.id, sectionParam, labGroupParam || "") as Array<Record<string, unknown>>)
    : [];

  const personalRow = db
    .prepare("SELECT mode, entries_json, source_filename, updated_at FROM personal_timetable_overrides WHERE user_id = ? AND semester_number = ?")
    .get(ctx.user.id, semesterParam) as
    | { mode: "OFFICIAL" | "PERSONAL"; entries_json: string; source_filename: string | null; updated_at: string }
    | undefined;

  const activeMode =
    modeParam === "OFFICIAL" || modeParam === "PERSONAL"
      ? modeParam
      : personalRow?.mode || "OFFICIAL";

  const personalEntries = personalRow ? JSON.parse(personalRow.entries_json) : [];
  const entries =
    activeMode === "PERSONAL" && Array.isArray(personalEntries) && personalEntries.length > 0
      ? personalEntries
      : officialRows.map((r) => ({
          id: r.id,
          day: r.day_of_week,
          startTime: r.start_time,
          endTime: r.end_time,
          subjectCode: r.subject_code,
          subjectName: r.subject_name,
          sessionType: r.session_type,
          room: r.room,
          faculty: r.faculty_name || "",
          labGroup: r.lab_group_code || null,
          color: r.color_hex || "#9D4EDD",
        }));

  const calendar = db
    .prepare(
      `SELECT * FROM academic_calendar
       WHERE semester_number = ? AND (section_id IS NULL OR section_id = ?)
       ORDER BY event_date ASC`
    )
    .all(semesterParam, sectionParam);

  // ICS calendar export
  if (req.nextUrl.searchParams.get("format") === "ics") {
    const dayToIcal = { Mon: "MO", Tue: "TU", Wed: "WE", Thu: "TH", Fri: "FR", Sat: "SA", Sun: "SU" } as Record<string, string>;
    const dayOffset = { Mon: 3, Tue: 4, Wed: 5, Thu: 6, Fri: 7 } as Record<string, number>;
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//BUNKD//IIIT Pune Timetable//EN",
    ];
    for (const e of entries) {
      if (e.sessionType === "BREAK") continue;
      const offset = dayOffset[e.day] ?? 3;
      const dtStart = `2026080${offset}T${String(e.startTime).replace(":", "")}00`;
      const dtEnd = `2026080${offset}T${String(e.endTime).replace(":", "")}00`;
      lines.push(
        "BEGIN:VEVENT",
        `UID:${e.id || uuid()}@bunkd.iiitp`,
        `SUMMARY:${e.subjectCode} - ${e.subjectName}`,
        `LOCATION:${e.room}`,
        `DESCRIPTION:Faculty: ${e.faculty || "TBA"} (${e.sessionType})`,
        `DTSTART;TZID=Asia/Kolkata:${dtStart}`,
        `DTEND;TZID=Asia/Kolkata:${dtEnd}`,
        `RRULE:FREQ=WEEKLY;BYDAY=${dayToIcal[e.day] || "MO"};COUNT=18`,
        "END:VEVENT"
      );
    }
    lines.push("END:VCALENDAR");
    return new NextResponse(lines.join("\r\n"), {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="bunkd-${sectionParam}.ics"`,
      },
    });
  }

  return NextResponse.json({
    version,
    section,
    activeMode,
    hasPersonalOverride: Boolean(personalRow && personalEntries.length > 0),
    personalUpdatedAt: personalRow?.updated_at ?? null,
    personalSourceFilename: personalRow?.source_filename ?? null,
    officialEntriesCount: officialRows.length,
    entries,
    calendar,
  });
}

const overrideEntrySchema = z.object({
  id: z.string().optional(),
  day: z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  subjectCode: z.string().min(1).max(24),
  subjectName: z.string().min(1).max(100),
  sessionType: z.enum(["THEORY", "LAB", "TUTORIAL", "BREAK"]),
  room: z.string().min(1).max(40),
  faculty: z.string().max(80).optional(),
  color: z.string().max(20).optional(),
});

const putTimetableSchema = z.object({
  semesterNumber: z.number().int().min(1).max(8),
  mode: z.enum(["OFFICIAL", "PERSONAL"]),
  sourceFilename: z.string().max(120).optional(),
  entries: z.array(overrideEntrySchema).optional(),
});

export async function PUT(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ctx.hasActiveAccess) return NextResponse.json({ error: "Payment required" }, { status: 402 });

  const body = await req.json().catch(() => ({}));
  const parsed = putTimetableSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid timetable override payload" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = getDb();

  const existing = db
    .prepare("SELECT entries_json FROM personal_timetable_overrides WHERE user_id = ? AND semester_number = ?")
    .get(ctx.user.id, d.semesterNumber) as { entries_json: string } | undefined;

  const entriesToStore = d.entries
    ? d.entries.map((e) => ({ ...e, id: e.id || uuid(), color: e.color || "#9D4EDD" }))
    : existing
    ? JSON.parse(existing.entries_json)
    : [];

  db.prepare(
    `INSERT INTO personal_timetable_overrides (id, user_id, semester_number, mode, entries_json, source_filename, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, semester_number) DO UPDATE SET
       mode = excluded.mode,
       entries_json = excluded.entries_json,
       source_filename = COALESCE(excluded.source_filename, personal_timetable_overrides.source_filename),
       updated_at = datetime('now')`
  ).run(uuid(), ctx.user.id, d.semesterNumber, d.mode, JSON.stringify(entriesToStore), d.sourceFilename ?? null);

  writeAuditLog({
    actorUserId: ctx.user.id,
    action: "PERSONAL_TIMETABLE_SAVED",
    targetType: "personal_timetable",
    targetId: String(d.semesterNumber),
    details: { mode: d.mode, count: entriesToStore.length },
  });

  return NextResponse.json({ ok: true, mode: d.mode, entriesCount: entriesToStore.length });
}
