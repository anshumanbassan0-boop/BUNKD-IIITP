import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, uuid } from "@/lib/db";
import { getAuthContext, writeAuditLog } from "@/lib/server-helpers";
import { computeSemesterAccessWindow } from "@/lib/semester-dates";

function requireAdmin(ctx: Awaited<ReturnType<typeof getAuthContext>>) {
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (ctx.user.role !== "admin") {
    return NextResponse.json({ error: "Forbidden: Administrator privileges required" }, { status: 403 });
  }
  return null;
}

export async function GET(req: NextRequest) {
  const ctx = await getAuthContext(req);
  const guard = requireAdmin(ctx);
  if (guard) return guard;

  const db = getDb();
  const students = db
    .prepare(
      `SELECT u.id, u.email, u.role, u.is_suspended, u.email_verified, u.created_at,
              sp.full_name, sp.mis_number, sp.program, sp.academic_year_label, sp.current_semester_number,
              sp.branch_code, sp.section_id, sp.lab_group_code,
              sa.status as access_status, sa.access_start, sa.access_end
       FROM users u
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN semester_access sa ON sa.student_id = u.id AND sa.semester_number = sp.current_semester_number
       ORDER BY u.created_at DESC`
    )
    .all();

  const payments = db
    .prepare(
      `SELECT p.*, u.email, sp.full_name, sp.mis_number, sp.section_id,
              s.name as semester_name, s.academic_year, s.start_date, s.end_date,
              adm.email as verified_by_email
       FROM payments p
       JOIN users u ON u.id = p.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = p.student_id
       LEFT JOIN academic_semesters s ON s.id = p.semester_id
       LEFT JOIN users adm ON adm.id = p.verified_by
       ORDER BY
         CASE p.payment_status WHEN 'PENDING_VERIFICATION' THEN 1 WHEN 'APPROVED' THEN 2 ELSE 3 END,
         p.submitted_at DESC LIMIT 200`
    )
    .all() as Array<Record<string, unknown>>;

  const revenueRow = db
    .prepare("SELECT COALESCE(SUM(amount_paise), 0) as total_paise, COUNT(*) as approved_count FROM payments WHERE payment_status = 'APPROVED'")
    .get() as { total_paise: number; approved_count: number };

  const semesterRevenue = db
    .prepare(
      `SELECT s.id as semester_id, s.name as semester_name, s.program, s.academic_year,
              COUNT(p.id) as approved_count, COALESCE(SUM(p.amount_paise), 0) as total_paise
       FROM academic_semesters s
       LEFT JOIN payments p ON p.semester_id = s.id AND p.payment_status = 'APPROVED'
       GROUP BY s.id
       ORDER BY s.program ASC, s.semester_number ASC`
    )
    .all();

  const semesterPasses = db
    .prepare(
      `SELECT sa.*, u.email, sp.full_name, sp.mis_number, s.name as semester_name, s.end_date
       FROM semester_access sa
       JOIN users u ON u.id = sa.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = sa.student_id
       LEFT JOIN academic_semesters s ON s.id = sa.semester_id
       ORDER BY sa.created_at DESC`
    )
    .all() as Array<{ status: string; access_end: string }>;

  const nowMs = Date.now();
  const activePassesCount = semesterPasses.filter(
    (p) => p.status === "ACTIVE" && new Date(p.access_end).getTime() > nowMs
  ).length;
  const expiredPassesCount = semesterPasses.filter(
    (p) => p.status === "EXPIRED" || new Date(p.access_end).getTime() <= nowMs
  ).length;

  const branches = db.prepare("SELECT * FROM branches ORDER BY code ASC").all();
  const sections = db.prepare("SELECT * FROM sections ORDER BY semester_number ASC, section_code ASC").all();
  const academicSemesters = db
    .prepare("SELECT * FROM academic_semesters ORDER BY program ASC, semester_number ASC")
    .all();
  const threshold = db.prepare("SELECT * FROM attendance_thresholds WHERE scope = 'GLOBAL'").get();
  const settings = db.prepare("SELECT * FROM platform_settings").all();
  const versions = db.prepare("SELECT * FROM timetable_versions ORDER BY created_at DESC").all();
  const calendar = db.prepare("SELECT * FROM academic_calendar ORDER BY event_date ASC").all();
  const auditLogs = db
    .prepare(
      `SELECT a.*, u.email as actor_email
       FROM audit_logs a LEFT JOIN users u ON u.id = COALESCE(a.admin_id, a.actor_user_id)
       ORDER BY a.created_at DESC LIMIT 80`
    )
    .all();

  return NextResponse.json({
    summary: {
      totalStudents: students.filter((s: Record<string, unknown>) => s.role === "student").length,
      approvedPayments: revenueRow.approved_count,
      pendingPayments: payments.filter((p) => p.payment_status === "PENDING_VERIFICATION").length,
      rejectedPayments: payments.filter((p) => p.payment_status === "REJECTED").length,
      totalRevenueInr: Math.round(revenueRow.total_paise / 100),
      activePassesCount,
      expiredPassesCount,
      sectionsCount: sections.length,
    },
    students,
    payments,
    semesterRevenue,
    semesterPasses,
    academicSemesters,
    branches,
    sections,
    threshold,
    settings,
    versions,
    calendar,
    auditLogs,
  });
}

const adminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("APPROVE_PAYMENT"),
    paymentId: z.string().min(4),
    confirmTransactionVerified: z.literal(true),
  }),
  z.object({
    action: z.literal("REJECT_PAYMENT"),
    paymentId: z.string().min(4),
    rejectionReason: z.string().trim().min(3, "Rejection reason is required").max(250),
  }),
  z.object({
    action: z.literal("REVOKE_ACCESS"),
    accessId: z.string().min(4),
    reason: z.string().trim().min(3).max(200),
  }),
  z.object({
    action: z.literal("UPSERT_SEMESTER"),
    id: z.string().min(4).max(60),
    academicYear: z.string().min(4).max(20),
    program: z.enum(["B.Tech", "M.Tech"]),
    semesterNumber: z.number().int().min(1).max(8),
    name: z.string().min(2).max(60),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    priceInr: z.number().int().min(1).max(5000),
    status: z.enum(["ACTIVE", "INACTIVE"]),
  }),
  z.object({
    action: z.literal("TOGGLE_SUSPEND"),
    userId: z.string(),
    suspend: z.boolean(),
  }),
  z.object({
    action: z.literal("UPDATE_THRESHOLD"),
    minPercentage: z.number().min(1).max(99),
    combineTheoryAndLab: z.boolean(),
  }),
  z.object({
    action: z.literal("UPDATE_SETTINGS"),
    accessPriceInr: z.number().min(1).max(5000),
    renewalPolicy: z.enum(["PER_SEMESTER", "ANNUAL", "LIFETIME"]),
    leaderboardMinConducted: z.number().int().min(1).max(50),
    leaderboardEnabled: z.boolean(),
  }),
  z.object({
    action: z.literal("ADD_BRANCH"),
    code: z.string().min(2).max(12),
    name: z.string().min(2).max(80),
  }),
  z.object({
    action: z.literal("ADD_CALENDAR_EVENT"),
    semesterNumber: z.number().int().min(1).max(8),
    eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    title: z.string().min(2).max(100),
    eventType: z.enum(["HOLIDAY", "CANCELLED_CLASS", "EXAM", "EVENT"]),
    sectionId: z.string().nullable().optional(),
    subjectCode: z.string().nullable().optional(),
  }),
  z.object({
    action: z.literal("PUBLISH_TIMETABLE_VERSION"),
    versionTag: z.string().min(2).max(40),
    title: z.string().min(2).max(120),
    effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    sectionId: z.string().min(2),
    entries: z.array(
      z.object({
        day: z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]),
        startTime: z.string(),
        endTime: z.string(),
        subjectCode: z.string(),
        subjectName: z.string(),
        sessionType: z.enum(["THEORY", "LAB", "TUTORIAL", "BREAK"]),
        room: z.string(),
        faculty: z.string().optional(),
        labGroup: z.string().nullable().optional(),
      })
    ),
  }),
  z.object({
    action: z.literal("BROADCAST_NOTIFICATION"),
    title: z.string().min(2).max(100),
    body: z.string().min(2).max(300),
  }),
]);

export async function POST(req: NextRequest) {
  const ctx = await getAuthContext(req);
  const guard = requireAdmin(ctx);
  if (guard) return guard;

  const body = await req.json().catch(() => ({}));
  const parsed = adminActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid admin payload" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = getDb();
  const adminId = ctx!.user.id;

  switch (d.action) {
    case "APPROVE_PAYMENT": {
      const payment = db
        .prepare("SELECT * FROM payments WHERE id = ?")
        .get(d.paymentId) as
        | {
            id: string;
            student_id: string;
            semester_id: string;
            semester_number: number;
            amount_paise: number;
            utr_reference: string;
            payment_status: string;
          }
        | undefined;

      if (!payment) {
        return NextResponse.json({ error: "Payment record not found" }, { status: 404 });
      }
      if (payment.payment_status !== "PENDING_VERIFICATION") {
        return NextResponse.json(
          { error: `Payment is already ${payment.payment_status}` },
          { status: 409 }
        );
      }

      const sem = db
        .prepare("SELECT * FROM academic_semesters WHERE id = ?")
        .get(payment.semester_id) as
        | { id: string; start_date: string; end_date: string; price_paise: number; name: string; program: string; semester_number: number }
        | undefined;

      if (!sem) {
        return NextResponse.json({ error: "Semester record missing" }, { status: 404 });
      }

      if (payment.amount_paise !== sem.price_paise) {
        return NextResponse.json(
          { error: `Amount mismatch: expected ${sem.price_paise} paise, got ${payment.amount_paise}` },
          { status: 400 }
        );
      }

      // Ensure no duplicate approved payment for same student + semester
      const dupApproved = db
        .prepare(
          "SELECT id FROM payments WHERE student_id = ? AND semester_id = ? AND payment_status = 'APPROVED' AND id != ?"
        )
        .get(payment.student_id, payment.semester_id, payment.id);
      if (dupApproved) {
        return NextResponse.json(
          { error: "Student already has an approved payment for this semester." },
          { status: 409 }
        );
      }

      const now = new Date();
      const verifiedAtIso = now.toISOString();
      const { accessStartUtc, accessEndUtc } = computeSemesterAccessWindow({
        verifiedAtUtc: now,
        semesterStartDate: sem.start_date,
        semesterEndDate: sem.end_date,
      });

      db.prepare(
        `UPDATE payments
         SET payment_status = 'APPROVED', verified_at = ?, verified_by = ?, rejection_reason = NULL
         WHERE id = ?`
      ).run(verifiedAtIso, adminId, payment.id);

      db.prepare(
        `INSERT INTO semester_access (id, student_id, semester_id, semester_number, payment_id, access_start, access_end, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
         ON CONFLICT(student_id, semester_id) DO UPDATE SET
           payment_id = excluded.payment_id,
           access_start = excluded.access_start,
           access_end = excluded.access_end,
           status = 'ACTIVE'`
      ).run(uuid(), payment.student_id, payment.semester_id, payment.semester_number, payment.id, accessStartUtc, accessEndUtc);

      // Update student's current_semester_number if this approval unlocks a newer semester
      db.prepare(
        `UPDATE student_profiles
         SET current_semester_number = ?, program = ?, updated_at = datetime('now')
         WHERE user_id = ? AND current_semester_number < ?`
      ).run(sem.semester_number, sem.program, payment.student_id, sem.semester_number);

      db.prepare(
        `INSERT INTO notifications (id, user_id, title, body, category)
         VALUES (?, ?, 'Payment Approved — You''re In!', ?, 'SYSTEM')`
      ).run(
        uuid(),
        payment.student_id,
        `Your ₹${Math.round(payment.amount_paise / 100)} UPI payment (UTR: ${payment.utr_reference}) for ${sem.name} has been verified!`
      );

      writeAuditLog({
        actorUserId: adminId,
        adminId,
        studentId: payment.student_id,
        paymentId: payment.id,
        action: "ADMIN_APPROVED_PAYMENT",
        targetType: "payment",
        targetId: payment.id,
        details: { utr: payment.utr_reference, semesterId: payment.semester_id, accessStartUtc, accessEndUtc },
      });

      return NextResponse.json({ ok: true, accessStartUtc, accessEndUtc });
    }

    case "REJECT_PAYMENT": {
      const payment = db
        .prepare("SELECT * FROM payments WHERE id = ?")
        .get(d.paymentId) as
        | { id: string; student_id: string; semester_id: string; utr_reference: string; payment_status: string }
        | undefined;
      if (!payment) {
        return NextResponse.json({ error: "Payment record not found" }, { status: 404 });
      }
      if (payment.payment_status === "APPROVED") {
        return NextResponse.json({ error: "Cannot reject an already approved payment" }, { status: 409 });
      }

      db.prepare(
        `UPDATE payments
         SET payment_status = 'REJECTED', rejection_reason = ?, verified_at = ?, verified_by = ?
         WHERE id = ?`
      ).run(d.rejectionReason, new Date().toISOString(), adminId, payment.id);

      db.prepare(
        `INSERT INTO notifications (id, user_id, title, body, category)
         VALUES (?, ?, 'Payment Verification Rejected', ?, 'RISK_ALERT')`
      ).run(
        uuid(),
        payment.student_id,
        `UTR ${payment.utr_reference} was rejected: ${d.rejectionReason}. Submit a valid ₹26 UPI transaction.`
      );

      writeAuditLog({
        actorUserId: adminId,
        adminId,
        studentId: payment.student_id,
        paymentId: payment.id,
        action: "ADMIN_REJECTED_PAYMENT",
        targetType: "payment",
        targetId: payment.id,
        details: { reason: d.rejectionReason, utr: payment.utr_reference },
      });

      return NextResponse.json({ ok: true });
    }

    case "REVOKE_ACCESS": {
      const row = db
        .prepare("SELECT id, student_id, payment_id FROM semester_access WHERE id = ?")
        .get(d.accessId) as { id: string; student_id: string; payment_id: string } | undefined;
      if (!row) return NextResponse.json({ error: "Access record not found" }, { status: 404 });

      db.prepare("UPDATE semester_access SET status = 'REVOKED' WHERE id = ?").run(row.id);
      writeAuditLog({
        actorUserId: adminId,
        adminId,
        studentId: row.student_id,
        paymentId: row.payment_id,
        action: "ADMIN_REVOKED_SEMESTER_ACCESS",
        targetType: "semester_access",
        targetId: row.id,
        details: { reason: d.reason },
      });
      return NextResponse.json({ ok: true });
    }

    case "UPSERT_SEMESTER": {
      const pricePaise = d.priceInr * 100;
      db.prepare(
        `INSERT INTO academic_semesters (id, academic_year, program, semester_number, name, start_date, end_date, price_paise, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           academic_year = excluded.academic_year,
           program = excluded.program,
           semester_number = excluded.semester_number,
           name = excluded.name,
           start_date = excluded.start_date,
           end_date = excluded.end_date,
           price_paise = excluded.price_paise,
           status = excluded.status`
      ).run(d.id, d.academicYear, d.program, d.semesterNumber, d.name, d.startDate, d.endDate, pricePaise, d.status);

      // Update active semester access end dates for this semester when admin edits semester dates
      const sampleAccess = db
        .prepare("SELECT id, access_start FROM semester_access WHERE semester_id = ? AND status = 'ACTIVE'")
        .all(d.id) as Array<{ id: string; access_start: string }>;
      for (const acc of sampleAccess) {
        const { accessEndUtc } = computeSemesterAccessWindow({
          verifiedAtUtc: new Date(acc.access_start),
          semesterStartDate: d.startDate,
          semesterEndDate: d.endDate,
        });
        db.prepare("UPDATE semester_access SET access_end = ? WHERE id = ?").run(accessEndUtc, acc.id);
      }

      writeAuditLog({
        actorUserId: adminId,
        adminId,
        action: "ADMIN_UPSERT_SEMESTER",
        targetType: "academic_semesters",
        targetId: d.id,
        details: d,
      });
      return NextResponse.json({ ok: true });
    }

    case "TOGGLE_SUSPEND": {
      if (d.userId === adminId) {
        return NextResponse.json({ error: "Cannot suspend yourself" }, { status: 400 });
      }
      db.prepare("UPDATE users SET is_suspended = ? WHERE id = ?").run(d.suspend ? 1 : 0, d.userId);
      writeAuditLog({
        actorUserId: adminId,
        adminId,
        studentId: d.userId,
        action: d.suspend ? "ADMIN_SUSPEND_USER" : "ADMIN_UNSUSPEND_USER",
        targetType: "user",
        targetId: d.userId,
      });
      return NextResponse.json({ ok: true });
    }

    case "UPDATE_THRESHOLD": {
      db.prepare(
        "UPDATE attendance_thresholds SET min_percentage = ?, combine_theory_and_lab = ?, updated_at = datetime('now') WHERE scope = 'GLOBAL'"
      ).run(d.minPercentage, d.combineTheoryAndLab ? 1 : 0);
      writeAuditLog({
        actorUserId: adminId,
        adminId,
        action: "ADMIN_THRESHOLD_UPDATED",
        targetType: "attendance_thresholds",
        details: { minPercentage: d.minPercentage, combineTheoryAndLab: d.combineTheoryAndLab },
      });
      return NextResponse.json({ ok: true });
    }

    case "UPDATE_SETTINGS": {
      const up = db.prepare(
        "INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')"
      );
      up.run("access_price_inr", String(d.accessPriceInr));
      up.run("renewal_policy", d.renewalPolicy);
      up.run("leaderboard_min_conducted", String(d.leaderboardMinConducted));
      up.run("leaderboard_enabled", d.leaderboardEnabled ? "true" : "false");
      // Sync semester price_paise across active semesters
      db.prepare("UPDATE academic_semesters SET price_paise = ?").run(Math.round(d.accessPriceInr * 100));
      writeAuditLog({
        actorUserId: adminId,
        adminId,
        action: "ADMIN_SETTINGS_UPDATED",
        targetType: "platform_settings",
        details: d,
      });
      return NextResponse.json({ ok: true });
    }

    case "ADD_BRANCH": {
      db.prepare("INSERT OR IGNORE INTO branches (id, code, name, is_active) VALUES (?, ?, ?, 1)").run(
        uuid(),
        d.code.toUpperCase(),
        d.name
      );
      writeAuditLog({
        actorUserId: adminId,
        adminId,
        action: "ADMIN_ADD_BRANCH",
        targetType: "branch",
        targetId: d.code.toUpperCase(),
      });
      return NextResponse.json({ ok: true });
    }

    case "ADD_CALENDAR_EVENT": {
      const id = uuid();
      db.prepare(
        "INSERT INTO academic_calendar (id, semester_number, event_date, title, event_type, section_id, subject_code) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).run(id, d.semesterNumber, d.eventDate, d.title, d.eventType, d.sectionId ?? null, d.subjectCode ?? null);
      writeAuditLog({
        actorUserId: adminId,
        adminId,
        action: "ADMIN_CALENDAR_EVENT",
        targetType: "academic_calendar",
        targetId: id,
        details: d,
      });
      return NextResponse.json({ ok: true, id });
    }

    case "PUBLISH_TIMETABLE_VERSION": {
      const activeVersion = db
        .prepare("SELECT id FROM timetable_versions WHERE is_active = 1 ORDER BY created_at DESC LIMIT 1")
        .get() as { id: string } | undefined;

      const newVerId = uuid();
      db.prepare("UPDATE timetable_versions SET is_active = 0").run();
      db.prepare(
        "INSERT INTO timetable_versions (id, version_tag, title, effective_date, source_pdf, is_active, published_by) VALUES (?, ?, ?, ?, 'Admin Revision', 1, ?)"
      ).run(newVerId, d.versionTag, d.title, d.effectiveDate, adminId);

      if (activeVersion) {
        const otherEntries = db
          .prepare("SELECT * FROM timetable_entries WHERE version_id = ? AND section_id != ?")
          .all(activeVersion.id, d.sectionId) as Array<{
          section_id: string;
          day_of_week: string;
          start_time: string;
          end_time: string;
          subject_code: string;
          subject_name: string;
          session_type: string;
          room: string;
          faculty_name: string | null;
          lab_group_code: string | null;
        }>;
        const cpStmt = db.prepare(
          `INSERT INTO timetable_entries (id, version_id, section_id, day_of_week, start_time, end_time, subject_code, subject_name, session_type, room, faculty_name, lab_group_code)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of otherEntries) {
          cpStmt.run(
            uuid(),
            newVerId,
            r.section_id,
            r.day_of_week,
            r.start_time,
            r.end_time,
            r.subject_code,
            r.subject_name,
            r.session_type,
            r.room,
            r.faculty_name ?? null,
            r.lab_group_code ?? null
          );
        }
      }

      const insNew = db.prepare(
        `INSERT INTO timetable_entries (id, version_id, section_id, day_of_week, start_time, end_time, subject_code, subject_name, session_type, room, faculty_name, lab_group_code)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const e of d.entries) {
        insNew.run(
          uuid(),
          newVerId,
          d.sectionId,
          e.day,
          e.startTime,
          e.endTime,
          e.subjectCode,
          e.subjectName,
          e.sessionType,
          e.room,
          e.faculty ?? null,
          e.labGroup ?? null
        );
      }

      writeAuditLog({
        actorUserId: adminId,
        adminId,
        action: "ADMIN_PUBLISHED_TIMETABLE",
        targetType: "timetable_version",
        targetId: d.versionTag,
        details: { sectionId: d.sectionId, entries: d.entries.length },
      });
      return NextResponse.json({ ok: true, versionId: newVerId });
    }

    case "BROADCAST_NOTIFICATION": {
      const students = db
        .prepare("SELECT id FROM users WHERE role = 'student' AND is_suspended = 0")
        .all() as Array<{ id: string }>;
      const ins = db.prepare(
        "INSERT INTO notifications (id, user_id, title, body, category) VALUES (?, ?, ?, ?, 'SYSTEM')"
      );
      for (const s of students) {
        ins.run(uuid(), s.id, d.title, d.body);
      }
      writeAuditLog({
        actorUserId: adminId,
        adminId,
        action: "ADMIN_BROADCAST_NOTIFICATION",
        targetType: "notification",
        details: { recipients: students.length, title: d.title },
      });
      return NextResponse.json({ ok: true, recipients: students.length });
    }
  }
}
