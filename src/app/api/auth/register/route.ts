import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, uuid } from "@/lib/db";
import { attachSessionCookie, checkRateLimit, hashPassword } from "@/lib/auth";
import { lookupSectionByMis } from "@/data/iiitp-timetable";
import { writeAuditLog } from "@/lib/server-helpers";

const registerSchema = z.object({
  fullName: z.string().min(2).max(80),
  email: z.string().email().max(120),
  password: z.string().min(8).max(128),
  misNumber: z.string().regex(/^\d{9}$/, "MIS must be 9 digits"),
  program: z.enum(["B.Tech", "M.Tech"]).default("B.Tech"),
  academicYearLabel: z.string().min(2).max(40),
  semesterNumber: z.number().int().min(1).max(8),
  branchCode: z.string().min(2).max(20),
  sectionId: z.string().min(2).max(60).optional(),
  labGroupCode: z.string().max(16).nullable().optional(),
  avatarUrl: z.string().max(200).optional(),
  username: z.string().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/).optional(),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`register:${ip}`, 15, 60_000).allowed) {
    return NextResponse.json({ error: "Too many registration attempts. Slow down." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Validation failed" },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const email = data.email.trim().toLowerCase();
  const db = getDb();

  const existingEmail = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existingEmail) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }

  const existingMis = db
    .prepare("SELECT id FROM student_profiles WHERE mis_number = ?")
    .get(data.misNumber);
  if (existingMis) {
    return NextResponse.json({ error: "This MIS number is already registered." }, { status: 409 });
  }

  const misLookup = lookupSectionByMis(data.misNumber);
  const chosenSectionId = data.sectionId || misLookup.sectionId || null;

  // Validate section exists if provided
  if (chosenSectionId) {
    const secRow = db.prepare("SELECT id FROM sections WHERE id = ?").get(chosenSectionId);
    if (!secRow) {
      return NextResponse.json({ error: "Invalid section selected." }, { status: 400 });
    }
  }

  const userId = uuid();
  const verifyToken = crypto.randomBytes(16).toString("hex");
  const username =
    data.username?.toLowerCase() ||
    `${data.fullName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12)}_${data.misNumber.slice(-4)}`;

  db.prepare(
    `INSERT INTO users (id, email, password_hash, email_verified, email_verify_token, role)
     VALUES (?, ?, ?, 0, ?, 'student')`
  ).run(userId, email, hashPassword(data.password), verifyToken);

  db.prepare(
    `INSERT INTO student_profiles (
       id, user_id, full_name, username, mis_number, program, academic_year_label,
       current_semester_number, branch_code, section_id, lab_group_code, avatar_url,
       onboarding_completed
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    uuid(),
    userId,
    data.fullName.trim(),
    username,
    data.misNumber,
    data.program,
    data.academicYearLabel,
    data.semesterNumber,
    data.branchCode,
    chosenSectionId,
    data.labGroupCode ?? misLookup.labGroup ?? null,
    data.avatarUrl || "⚡",
    chosenSectionId ? 1 : 0
  );

  db.prepare(
    `INSERT INTO notifications (id, user_id, title, body, category)
     VALUES (?, ?, 'Verify your IIITP email', 'Activate email verification anytime from Profile Settings or use the verification link.', 'SYSTEM')`
  ).run(uuid(), userId);

  writeAuditLog({
    actorUserId: userId,
    action: "USER_REGISTERED",
    targetType: "user",
    targetId: userId,
    details: { sectionId: chosenSectionId, semester: data.semesterNumber },
    ipAddress: ip,
  });

  const res = NextResponse.json(
    {
      ok: true,
      userId,
      emailVerificationToken: verifyToken,
      misLookup,
      nextStep: chosenSectionId ? "/payment" : "/onboarding",
    },
    { status: 201 }
  );
  attachSessionCookie(res, { userId, role: "student", email });
  return res;
}
