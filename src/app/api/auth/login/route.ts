import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { attachSessionCookie, checkRateLimit, verifyPassword } from "@/lib/auth";
import { resolveSemesterId, writeAuditLog } from "@/lib/server-helpers";
import { isWithinAccessWindow } from "@/lib/semester-dates";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`login:${ip}`, 25, 60_000).allowed) {
    return NextResponse.json({ error: "Too many login attempts. Wait a minute." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please enter a valid email and password." }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const db = getDb();
  const user = db
    .prepare("SELECT id, email, password_hash, role, is_suspended FROM users WHERE email = ?")
    .get(email) as
    | { id: string; email: string; password_hash: string; role: "student" | "admin"; is_suspended: number }
    | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  if (user.is_suspended) {
    return NextResponse.json(
      { error: "This account has been suspended by an administrator." },
      { status: 403 }
    );
  }

  writeAuditLog({
    actorUserId: user.id,
    action: "USER_LOGIN",
    targetType: "user",
    targetId: user.id,
    ipAddress: ip,
  });

  const profile = db
    .prepare("SELECT program, current_semester_number, onboarding_completed FROM student_profiles WHERE user_id = ?")
    .get(user.id) as { program: string; current_semester_number: number; onboarding_completed: number } | undefined;

  const semId = resolveSemesterId(profile?.program, profile?.current_semester_number ?? 1);
  const access = db
    .prepare(
      `SELECT sa.access_start, sa.access_end, sa.status
       FROM semester_access sa
       JOIN payments p ON p.id = sa.payment_id
       WHERE sa.student_id = ? AND sa.semester_id = ? AND p.payment_status = 'APPROVED'`
    )
    .get(user.id, semId) as { access_start: string; access_end: string; status: string } | undefined;

  let nextStep = "/dashboard";
  if (user.role === "admin") {
    nextStep = "/admin";
  } else if (!profile?.onboarding_completed) {
    nextStep = "/onboarding";
  } else if (!access) {
    nextStep = "/payment";
  } else if (
    access.status !== "ACTIVE" ||
    !isWithinAccessWindow({ accessStartUtc: access.access_start, accessEndUtc: access.access_end })
  ) {
    nextStep = "/renew";
  }

  const res = NextResponse.json({ ok: true, role: user.role, nextStep });
  attachSessionCookie(res, { userId: user.id, role: user.role, email: user.email });
  return res;
}
