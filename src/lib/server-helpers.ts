import { getDb, uuid } from "@/lib/db";
import { getSessionFromCookies, getSessionFromRequest, type SessionPayload } from "@/lib/auth";
import { calculateAttendanceStats, round2, type AttendanceStats } from "@/lib/attendance-engine";
import { isWithinAccessWindow } from "@/lib/semester-dates";
import type { NextRequest } from "next/server";

export type AccessStatusCode =
  | "ACTIVE"
  | "PENDING_VERIFICATION"
  | "REJECTED"
  | "EXPIRED"
  | "UPCOMING"
  | "UNPAID";

export interface AcademicSemesterRow {
  id: string;
  academic_year: string;
  program: "B.Tech" | "M.Tech";
  semester_number: number;
  name: string;
  start_date: string;
  end_date: string;
  price_paise: number;
  status: "ACTIVE" | "INACTIVE";
}

export interface PaymentRow {
  id: string;
  student_id: string;
  semester_id: string;
  semester_number: number;
  amount_paise: number;
  currency: string;
  utr_reference: string;
  payment_screenshot: string | null;
  paid_at: string | null;
  payment_status: "PENDING_VERIFICATION" | "APPROVED" | "REJECTED";
  submitted_at: string;
  verified_at: string | null;
  verified_by: string | null;
  rejection_reason: string | null;
}

export interface SemesterAccessRow {
  id: string;
  student_id: string;
  semester_id: string;
  semester_number: number;
  payment_id: string;
  access_start: string;
  access_end: string;
  status: "ACTIVE" | "EXPIRED" | "REVOKED";
}

export interface StudentContext {
  session: SessionPayload;
  user: {
    id: string;
    email: string;
    role: "student" | "admin";
    email_verified: number;
    is_suspended: number;
  };
  profile: {
    id: string;
    user_id: string;
    full_name: string;
    username: string | null;
    mis_number: string;
    program: "B.Tech" | "M.Tech";
    academic_year_label: string;
    current_semester_number: number;
    branch_code: string;
    section_id: string | null;
    lab_group_code: string | null;
    avatar_url: string | null;
    banner_style: string | null;
    bio: string | null;
    leaderboard_opt_in: number;
    public_profile: number;
    onboarding_completed: number;
    streak_days: number;
    last_streak_date: string | null;
    notification_prefs_json: string;
  } | null;
  currentSemester: AcademicSemesterRow | null;
  latestPayment: PaymentRow | null;
  accessRecord: SemesterAccessRow | null;
  accessStatus: AccessStatusCode;
  hasActiveAccess: boolean;
  accessPricePaise: number;
  accessPriceInr: number;
  thresholdPercent: number;
  combineTheoryAndLab: boolean;
}

export function resolveSemesterId(program: string | undefined, semesterNumber: number): string {
  const prefix = program === "M.Tech" ? "MTECH" : "BTECH";
  return `${prefix}-2026-27-SEM-${semesterNumber}`;
}

/**
 * Central subscription verification service.
 * Enforces:
 *   payment_status === 'APPROVED'
 *   AND now >= access_start
 *   AND now < access_end
 *   AND account_status === 'ACTIVE' (not suspended)
 *   AND semester_id matches student's current semester.
 * Automatically transitions expired semester_access rows to 'EXPIRED' on check.
 */
export async function getAuthContext(req?: NextRequest, nowOverride?: Date): Promise<StudentContext | null> {
  const session = req ? getSessionFromRequest(req) : await getSessionFromCookies();
  if (!session) return null;

  const db = getDb();
  const user = db
    .prepare("SELECT id, email, role, email_verified, is_suspended FROM users WHERE id = ?")
    .get(session.userId) as StudentContext["user"] | undefined;

  if (!user || user.is_suspended) return null;

  const profile = db
    .prepare("SELECT * FROM student_profiles WHERE user_id = ?")
    .get(user.id) as StudentContext["profile"] | undefined;

  const currentSemNum = profile?.current_semester_number ?? 1;
  const program = profile?.program ?? "B.Tech";
  const currentSemesterId = resolveSemesterId(program, currentSemNum);

  const currentSemester = db
    .prepare("SELECT * FROM academic_semesters WHERE id = ?")
    .get(currentSemesterId) as AcademicSemesterRow | undefined;

  const priceRow = db
    .prepare("SELECT value FROM platform_settings WHERE key = 'access_price_inr'")
    .get() as { value: string } | undefined;
  const globalPricePaise = Math.max(100, Math.round((Number(priceRow?.value ?? 26) || 26) * 100));
  const accessPricePaise = currentSemester?.price_paise || globalPricePaise;
  const accessPriceInr = Math.round(accessPricePaise / 100);

  const thresholdRow = db
    .prepare("SELECT min_percentage, combine_theory_and_lab FROM attendance_thresholds WHERE scope = 'GLOBAL'")
    .get() as { min_percentage: number; combine_theory_and_lab: number } | undefined;

  const latestPayment = db
    .prepare(
      `SELECT * FROM payments
       WHERE student_id = ? AND semester_id = ?
       ORDER BY submitted_at DESC LIMIT 1`
    )
    .get(user.id, currentSemesterId) as PaymentRow | undefined;

  const accessRecord = db
    .prepare(
      `SELECT sa.*
       FROM semester_access sa
       JOIN payments p ON p.id = sa.payment_id
       WHERE sa.student_id = ? AND sa.semester_id = ? AND p.payment_status = 'APPROVED'
       LIMIT 1`
    )
    .get(user.id, currentSemesterId) as SemesterAccessRow | undefined;

  let accessStatus: AccessStatusCode = "UNPAID";
  let hasActiveAccess = false;
  const now = nowOverride ?? new Date();

  if (user.role === "admin") {
    accessStatus = "ACTIVE";
    hasActiveAccess = true;
  } else if (accessRecord) {
    const nowMs = now.getTime();
    const startMs = new Date(accessRecord.access_start).getTime();
    const endMs = new Date(accessRecord.access_end).getTime();

    if (accessRecord.status === "REVOKED") {
      accessStatus = "UNPAID";
    } else if (nowMs >= endMs) {
      if (accessRecord.status !== "EXPIRED") {
        db.prepare("UPDATE semester_access SET status = 'EXPIRED' WHERE id = ?").run(accessRecord.id);
        accessRecord.status = "EXPIRED";
      }
      accessStatus = "EXPIRED";
    } else if (nowMs < startMs) {
      accessStatus = "UPCOMING";
    } else if (isWithinAccessWindow({ now, accessStartUtc: accessRecord.access_start, accessEndUtc: accessRecord.access_end })) {
      accessStatus = "ACTIVE";
      hasActiveAccess = true;
    }
  } else if (latestPayment) {
    if (latestPayment.payment_status === "PENDING_VERIFICATION") {
      accessStatus = "PENDING_VERIFICATION";
    } else if (latestPayment.payment_status === "REJECTED") {
      accessStatus = "REJECTED";
    }
  }

  return {
    session,
    user,
    profile: profile ?? null,
    currentSemester: currentSemester ?? null,
    latestPayment: latestPayment ?? null,
    accessRecord: accessRecord ?? null,
    accessStatus,
    hasActiveAccess,
    accessPricePaise,
    accessPriceInr,
    thresholdPercent: Number(thresholdRow?.min_percentage ?? 75),
    combineTheoryAndLab: Boolean(thresholdRow?.combine_theory_and_lab),
  };
}

export function writeAuditLog(params: {
  actorUserId?: string | null;
  adminId?: string | null;
  action: string;
  studentId?: string | null;
  paymentId?: string | null;
  targetType: string;
  targetId?: string | null;
  details?: unknown;
  ipAddress?: string | null;
}) {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_logs (id, actor_user_id, admin_id, action, student_id, payment_id, target_type, target_id, details, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    uuid(),
    params.actorUserId ?? params.adminId ?? null,
    params.adminId ?? null,
    params.action,
    params.studentId ?? null,
    params.paymentId ?? null,
    params.targetType,
    params.targetId ?? null,
    params.details ? JSON.stringify(params.details) : null,
    params.ipAddress ?? null
  );
}

export interface SubjectAttendanceSummary {
  subjectCode: string;
  subjectName: string;
  sessionType: "THEORY" | "LAB" | "TUTORIAL";
  facultyName: string;
  colorHex: string;
  stats: AttendanceStats;
}

export function computeStudentAttendance(params: {
  userId: string;
  semesterNumber: number;
  sectionId: string;
  thresholdPercent: number;
}): {
  subjects: SubjectAttendanceSummary[];
  overall: AttendanceStats;
  history: Array<{
    id: string;
    subject_code: string;
    session_type: string;
    session_date: string;
    session_slot: string | null;
    status: string;
    source: string;
    note: string | null;
    created_at: string;
  }>;
  corrections: Array<{
    id: string;
    subject_code: string;
    action: string;
    previous_status: string | null;
    new_status: string | null;
    reason: string | null;
    created_at: string;
  }>;
} {
  const db = getDb();
  const subjectDefs = db
    .prepare(
      `SELECT code, name, session_type, faculty_name, color_hex
       FROM subjects WHERE section_id = ? ORDER BY session_type ASC, code ASC`
    )
    .all(params.sectionId) as Array<{
    code: string;
    name: string;
    session_type: "THEORY" | "LAB" | "TUTORIAL";
    faculty_name: string | null;
    color_hex: string;
  }>;

  const aggRows = db
    .prepare(
      `SELECT subject_code, session_type,
              SUM(CASE WHEN status = 'ATTENDED' THEN 1 ELSE 0 END) as attended,
              SUM(CASE WHEN status = 'MISSED' THEN 1 ELSE 0 END) as missed,
              SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled
       FROM attendance_records
       WHERE user_id = ? AND semester_number = ? AND is_deleted = 0
       GROUP BY subject_code, session_type`
    )
    .all(params.userId, params.semesterNumber) as Array<{
    subject_code: string;
    session_type: "THEORY" | "LAB" | "TUTORIAL";
    attended: number;
    missed: number;
    cancelled: number;
  }>;

  const aggMap = new Map<string, { attended: number; missed: number; cancelled: number }>();
  for (const r of aggRows) {
    aggMap.set(`${r.subject_code}::${r.session_type}`, {
      attended: Number(r.attended || 0),
      missed: Number(r.missed || 0),
      cancelled: Number(r.cancelled || 0),
    });
  }

  let totalAttended = 0;
  let totalMissed = 0;
  let totalCancelled = 0;
  const seenKeys = new Set<string>();
  const subjects: SubjectAttendanceSummary[] = [];

  for (const sub of subjectDefs) {
    const key = `${sub.code}::${sub.session_type}`;
    seenKeys.add(key);
    const counts = aggMap.get(key) ?? { attended: 0, missed: 0, cancelled: 0 };
    totalAttended += counts.attended;
    totalMissed += counts.missed;
    totalCancelled += counts.cancelled;
    subjects.push({
      subjectCode: sub.code,
      subjectName: sub.name,
      sessionType: sub.session_type,
      facultyName: sub.faculty_name || "TBA",
      colorHex: sub.color_hex || "#9D4EDD",
      stats: calculateAttendanceStats({
        attended: counts.attended,
        missed: counts.missed,
        cancelled: counts.cancelled,
        thresholdPercent: params.thresholdPercent,
      }),
    });
  }

  for (const r of aggRows) {
    const key = `${r.subject_code}::${r.session_type}`;
    if (seenKeys.has(key)) continue;
    totalAttended += Number(r.attended || 0);
    totalMissed += Number(r.missed || 0);
    totalCancelled += Number(r.cancelled || 0);
    subjects.push({
      subjectCode: r.subject_code,
      subjectName: r.subject_code,
      sessionType: r.session_type,
      facultyName: "Custom",
      colorHex: "#9D4EDD",
      stats: calculateAttendanceStats({
        attended: Number(r.attended || 0),
        missed: Number(r.missed || 0),
        cancelled: Number(r.cancelled || 0),
        thresholdPercent: params.thresholdPercent,
      }),
    });
  }

  const overall = calculateAttendanceStats({
    attended: totalAttended,
    missed: totalMissed,
    cancelled: totalCancelled,
    thresholdPercent: params.thresholdPercent,
  });

  const history = db
    .prepare(
      `SELECT id, subject_code, session_type, session_date, session_slot, status, source, note, created_at
       FROM attendance_records
       WHERE user_id = ? AND semester_number = ? AND is_deleted = 0
       ORDER BY session_date DESC, created_at DESC LIMIT 80`
    )
    .all(params.userId, params.semesterNumber) as Array<{
    id: string;
    subject_code: string;
    session_type: string;
    session_date: string;
    session_slot: string | null;
    status: string;
    source: string;
    note: string | null;
    created_at: string;
  }>;

  const corrections = db
    .prepare(
      `SELECT id, subject_code, action, previous_status, new_status, reason, created_at
       FROM attendance_corrections
       WHERE user_id = ?
       ORDER BY created_at DESC LIMIT 30`
    )
    .all(params.userId) as Array<{
    id: string;
    subject_code: string;
    action: string;
    previous_status: string | null;
    new_status: string | null;
    reason: string | null;
    created_at: string;
  }>;

  return { subjects, overall, history, corrections };
}

export function evaluateAndUnlockAchievements(params: {
  userId: string;
  semesterNumber: number;
  sectionId: string;
  thresholdPercent: number;
}): string[] {
  const db = getDb();
  const { subjects, overall } = computeStudentAttendance(params);
  const profile = db
    .prepare("SELECT streak_days FROM student_profiles WHERE user_id = ?")
    .get(params.userId) as { streak_days: number } | undefined;

  const novAttended = db
    .prepare(
      `SELECT COUNT(*) as c FROM attendance_records
       WHERE user_id = ? AND semester_number = ? AND is_deleted = 0 AND status = 'ATTENDED' AND session_date LIKE '2026-11-%'`
    )
    .get(params.userId, params.semesterNumber) as { c: number };

  const unlocked: string[] = [];
  const tryUnlock = (id: string, condition: boolean) => {
    if (!condition) return;
    const res = db
      .prepare("INSERT OR IGNORE INTO student_achievements (id, user_id, achievement_id) VALUES (?, ?, ?)")
      .run(uuid(), params.userId, id);
    if (res.changes > 0) {
      unlocked.push(id);
      db.prepare(
        `INSERT INTO notifications (id, user_id, title, body, category)
         VALUES (?, ?, ?, ?, 'ACHIEVEMENT')`
      ).run(uuid(), params.userId, "Achievement Unlocked!", `You unlocked badge: ${id.replaceAll("_", " ")}`);
    }
  };

  tryUnlock("ATTENDANCE_KING", overall.totalConducted >= 15 && overall.percentage >= 90);
  tryUnlock("PERFECT_WEEK", (profile?.streak_days ?? 0) >= 5);
  tryUnlock(
    "HUNDRED_CLUB",
    subjects.some((s) => s.stats.totalConducted >= 5 && s.stats.percentage === 100)
  );
  tryUnlock("CONSISTENCY_BEAST", (profile?.streak_days ?? 0) >= 7);
  tryUnlock(
    "ACADEMIC_WARRIOR",
    subjects.some((s) => s.stats.totalConducted > 0) &&
      subjects
        .filter((s) => s.stats.totalConducted > 0)
        .every((s) => s.stats.percentage >= params.thresholdPercent)
  );
  tryUnlock(
    "THE_SURVIVOR",
    overall.totalConducted >= 20 && overall.percentage >= 75 && overall.percentage <= 78
  );
  tryUnlock("NO_BUNK_NOVEMBER", (novAttended?.c ?? 0) >= 20);

  return unlocked;
}

export function getWrappedSummary(params: {
  userId: string;
  semesterNumber: number;
  sectionId: string;
  thresholdPercent: number;
}) {
  const db = getDb();
  const { subjects, overall } = computeStudentAttendance(params);
  const activeSubjects = subjects.filter((s) => s.stats.totalConducted > 0);
  const sorted = [...activeSubjects].sort((a, b) => b.stats.percentage - a.stats.percentage);
  const bestSubject = sorted[0] ?? null;
  const worstSubject = sorted[sorted.length - 1] ?? null;

  const weekdayRows = db
    .prepare(
      `SELECT strftime('%w', session_date) as dow, COUNT(*) as attended_count
       FROM attendance_records
       WHERE user_id = ? AND semester_number = ? AND is_deleted = 0 AND status = 'ATTENDED'
       GROUP BY dow ORDER BY attended_count DESC`
    )
    .all(params.userId, params.semesterNumber) as Array<{ dow: string; attended_count: number }>;

  const dowNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const topDow = weekdayRows[0] ? dowNames[Number(weekdayRows[0].dow)] || "Monday" : "Monday";

  const profile = db
    .prepare("SELECT full_name, streak_days, section_id FROM student_profiles WHERE user_id = ?")
    .get(params.userId) as { full_name: string; streak_days: number; section_id: string } | undefined;

  let personality = "The Fresh Contender";
  if (overall.totalConducted > 0) {
    if (overall.percentage >= 92) personality = "Certified Academic Weapon";
    else if (overall.percentage >= 84) personality = "The Strategic Survivor";
    else if (overall.percentage >= 75) personality = "75% Razor-Edge Tactician";
    else if (overall.percentage >= 65) personality = "High-Risk Bunk Economist";
    else personality = "Professor's Mythical Sighting";
  }

  return {
    monthLabel: "NOVEMBER 2026",
    studentName: profile?.full_name || "IIITP Student",
    overallPercentage: round2(overall.percentage),
    attended: overall.attended,
    missed: overall.missed,
    totalConducted: overall.totalConducted,
    streakDays: profile?.streak_days ?? 0,
    mostConsistentWeekday: topDow,
    bestSubject: bestSubject
      ? {
          code: bestSubject.subjectCode,
          name: bestSubject.subjectName,
          percentage: bestSubject.stats.percentage,
        }
      : null,
    worstSubject: worstSubject
      ? {
          code: worstSubject.subjectCode,
          name: worstSubject.subjectName,
          percentage: worstSubject.stats.percentage,
        }
      : null,
    personality,
  };
}
