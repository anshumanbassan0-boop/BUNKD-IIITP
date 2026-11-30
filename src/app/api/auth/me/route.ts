import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { clearSessionCookieOnResponse } from "@/lib/auth";
import { getAuthContext, writeAuditLog } from "@/lib/server-helpers";

export async function GET(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const db = getDb();
  const branches = db.prepare("SELECT code, name FROM branches WHERE is_active = 1").all();
  const sections = db
    .prepare(
      `SELECT s.*, (
         SELECT json_group_array(json_object('code', lg.code, 'label', lg.label, 'misDisplay', lg.mis_range_display))
         FROM lab_groups lg WHERE lg.section_id = s.id
       ) as lab_groups_json
       FROM sections s ORDER BY semester_number ASC, program ASC, section_code ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const formattedSections = sections.map((s) => ({
    ...s,
    labGroups: JSON.parse(String(s.lab_groups_json || "[]")),
  }));

  const semesters = db
    .prepare("SELECT * FROM academic_semesters ORDER BY program ASC, semester_number ASC")
    .all();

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
    authenticated: true,
    user: ctx.user,
    profile: ctx.profile,
    currentSemester: ctx.currentSemester,
    latestPayment: ctx.latestPayment,
    accessRecord: ctx.accessRecord,
    accessStatus: ctx.accessStatus,
    hasActiveAccess: ctx.hasActiveAccess,
    accessPricePaise: ctx.accessPricePaise,
    accessPriceInr: ctx.accessPriceInr,
    thresholdPercent: ctx.thresholdPercent,
    combineTheoryAndLab: ctx.combineTheoryAndLab,
    branches,
    sections: formattedSections,
    semesters,
    paymentHistory,
  });
}

const patchProfileSchema = z.object({
  fullName: z.string().min(2).max(80).optional(),
  username: z.string().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/).optional(),
  misNumber: z.string().regex(/^\d{9}$/).optional(),
  program: z.enum(["B.Tech", "M.Tech"]).optional(),
  academicYearLabel: z.string().min(2).max(40).optional(),
  currentSemesterNumber: z.number().int().min(1).max(8).optional(),
  branchCode: z.string().min(2).max(20).optional(),
  sectionId: z.string().min(2).max(60).optional(),
  labGroupCode: z.string().max(16).nullable().optional(),
  avatarUrl: z.string().max(200).optional(),
  bannerStyle: z.string().max(40).optional(),
  bio: z.string().max(200).optional(),
  leaderboardOptIn: z.boolean().optional(),
  publicProfile: z.boolean().optional(),
  onboardingCompleted: z.boolean().optional(),
  notificationPrefs: z
    .object({
      before30: z.boolean(),
      before10: z.boolean(),
      atStart: z.boolean(),
      nextDayDigest: z.boolean(),
    })
    .optional(),
});

export async function PATCH(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const parsed = patchProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid profile update" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = getDb();

  if (d.username) {
    const dup = db
      .prepare("SELECT user_id FROM student_profiles WHERE username = ? AND user_id != ?")
      .get(d.username.toLowerCase(), ctx.user.id);
    if (dup) return NextResponse.json({ error: "Username already taken" }, { status: 409 });
  }

  if (d.misNumber) {
    const dup = db
      .prepare("SELECT user_id FROM student_profiles WHERE mis_number = ? AND user_id != ?")
      .get(d.misNumber, ctx.user.id);
    if (dup) return NextResponse.json({ error: "MIS number already linked to another student" }, { status: 409 });
  }

  const cur = ctx.profile;
  if (!cur) return NextResponse.json({ error: "Profile not found" }, { status: 404 });

  db.prepare(
    `UPDATE student_profiles SET
       full_name = ?,
       username = ?,
       mis_number = ?,
       program = ?,
       academic_year_label = ?,
       current_semester_number = ?,
       branch_code = ?,
       section_id = ?,
       lab_group_code = ?,
       avatar_url = ?,
       banner_style = ?,
       bio = ?,
       leaderboard_opt_in = ?,
       public_profile = ?,
       onboarding_completed = ?,
       notification_prefs_json = ?,
       updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(
    d.fullName ?? cur.full_name,
    d.username ? d.username.toLowerCase() : cur.username,
    d.misNumber ?? cur.mis_number,
    d.program ?? cur.program,
    d.academicYearLabel ?? cur.academic_year_label,
    d.currentSemesterNumber ?? cur.current_semester_number,
    d.branchCode ?? cur.branch_code,
    d.sectionId ?? cur.section_id,
    d.labGroupCode !== undefined ? d.labGroupCode : cur.lab_group_code,
    d.avatarUrl ?? cur.avatar_url,
    d.bannerStyle ?? cur.banner_style,
    d.bio ?? cur.bio,
    d.leaderboardOptIn !== undefined ? (d.leaderboardOptIn ? 1 : 0) : cur.leaderboard_opt_in,
    d.publicProfile !== undefined ? (d.publicProfile ? 1 : 0) : cur.public_profile,
    d.onboardingCompleted !== undefined ? (d.onboardingCompleted ? 1 : 0) : cur.onboarding_completed,
    d.notificationPrefs ? JSON.stringify(d.notificationPrefs) : cur.notification_prefs_json,
    ctx.user.id
  );

  writeAuditLog({
    actorUserId: ctx.user.id,
    studentId: ctx.user.id,
    action: "PROFILE_UPDATED",
    targetType: "student_profile",
    targetId: ctx.user.id,
    details: { semester: d.currentSemesterNumber ?? cur.current_semester_number, section: d.sectionId ?? cur.section_id },
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (ctx.user.role === "admin") {
    return NextResponse.json({ error: "Admin accounts cannot be self-deleted." }, { status: 403 });
  }

  const db = getDb();
  writeAuditLog({
    actorUserId: ctx.user.id,
    studentId: ctx.user.id,
    action: "ACCOUNT_DELETED",
    targetType: "user",
    targetId: ctx.user.id,
  });
  db.prepare("DELETE FROM users WHERE id = ?").run(ctx.user.id);
  const res = NextResponse.json({ ok: true });
  clearSessionCookieOnResponse(res);
  return res;
}
