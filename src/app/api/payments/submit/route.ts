import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, uuid } from "@/lib/db";
import { checkRateLimit } from "@/lib/auth";
import { getAuthContext, resolveSemesterId, writeAuditLog } from "@/lib/server-helpers";

const submitSchema = z.object({
  semesterId: z.string().min(4).max(60).optional(),
  semesterNumber: z.number().int().min(1).max(8).optional(),
  utrReference: z
    .string()
    .trim()
    .min(8, "Enter a valid UPI UTR / Reference number (at least 8 characters)")
    .max(40, "UTR reference too long")
    .regex(/^[a-zA-Z0-9_-]+$/, "UTR must contain only letters, numbers, hyphens, or underscores"),
  paidAt: z.string().min(4).max(60).optional(),
  paymentScreenshot: z.string().max(2_200_000).nullable().optional(),
});

export async function POST(req: NextRequest) {
  const ctx = await getAuthContext(req);
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!checkRateLimit(`paysubmit:${ctx.user.id}`, 10, 60_000).allowed) {
    return NextResponse.json({ error: "Too many submission attempts. Please wait a minute." }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = submitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid payment submission" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const db = getDb();
  const profile = ctx.profile;
  if (!profile) {
    return NextResponse.json({ error: "Student profile incomplete." }, { status: 400 });
  }

  const targetSemNum = d.semesterNumber ?? profile.current_semester_number;
  const targetSemId = d.semesterId || resolveSemesterId(profile.program, targetSemNum);

  const semRow = db
    .prepare("SELECT * FROM academic_semesters WHERE id = ?")
    .get(targetSemId) as
    | { id: string; semester_number: number; price_paise: number; status: string; name: string }
    | undefined;

  if (!semRow) {
    return NextResponse.json({ error: "Selected semester not found." }, { status: 404 });
  }

  // Never trust amount from frontend — always compute server-side from configured semester price (default 2600 paise = ₹26)
  const authoritativeAmountPaise = semRow.price_paise || ctx.accessPricePaise || 2600;

  // Check if student already has an APPROVED payment for this semester (never charge twice!)
  const alreadyApproved = db
    .prepare(
      "SELECT id, utr_reference FROM payments WHERE student_id = ? AND semester_id = ? AND payment_status = 'APPROVED'"
    )
    .get(ctx.user.id, semRow.id) as { id: string; utr_reference: string } | undefined;

  if (alreadyApproved) {
    return NextResponse.json(
      { error: `You already have an approved ₹${Math.round(authoritativeAmountPaise / 100)} pass for ${semRow.name}.` },
      { status: 409 }
    );
  }

  // Check if student already has a PENDING_VERIFICATION submission for this semester
  const alreadyPending = db
    .prepare(
      "SELECT id FROM payments WHERE student_id = ? AND semester_id = ? AND payment_status = 'PENDING_VERIFICATION'"
    )
    .get(ctx.user.id, semRow.id);

  if (alreadyPending) {
    return NextResponse.json(
      { error: "You already have a payment pending admin verification for this semester." },
      { status: 409 }
    );
  }

  const normalizedUtr = d.utrReference.trim().toUpperCase();

  // Prevent duplicate UTR across ALL students and ALL semesters
  const dupUtr = db
    .prepare("SELECT id FROM payments WHERE UPPER(utr_reference) = ?")
    .get(normalizedUtr);
  if (dupUtr) {
    return NextResponse.json(
      { error: "This UTR / transaction reference has already been submitted." },
      { status: 409 }
    );
  }

  // Validate screenshot data URL if supplied
  let safeScreenshot: string | null = null;
  if (d.paymentScreenshot) {
    if (!/^data:image\/(png|jpeg|jpg|webp);base64,/.test(d.paymentScreenshot)) {
      return NextResponse.json({ error: "Screenshot must be a PNG, JPG, or WEBP image." }, { status: 400 });
    }
    safeScreenshot = d.paymentScreenshot;
  }

  const paymentId = uuid();
  db.prepare(
    `INSERT INTO payments (
       id, student_id, semester_id, semester_number, amount_paise, currency,
       utr_reference, payment_screenshot, paid_at, payment_status, submitted_at
     ) VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, ?, 'PENDING_VERIFICATION', datetime('now'))`
  ).run(
    paymentId,
    ctx.user.id,
    semRow.id,
    semRow.semester_number,
    authoritativeAmountPaise,
    normalizedUtr,
    safeScreenshot,
    d.paidAt || new Date().toISOString()
  );

  // If student is renewing into next semester, switch their current_semester_number once they submit or on approval — keep profile intact until approval, or update target semester if requested?
  // Wait: keeping profile.current_semester_number intact until approval ensures previous semester records stay safe, OR if they're paying for next semester after expiry, store the submission against targetSemId!

  db.prepare(
    `INSERT INTO notifications (id, user_id, title, body, category)
     VALUES (?, ?, 'Payment Submitted', ?, 'SYSTEM')`
  ).run(
    uuid(),
    ctx.user.id,
    `UTR ${normalizedUtr} for ${semRow.name} (₹${Math.round(authoritativeAmountPaise / 100)}) is PENDING_VERIFICATION. Admin will verify against Google Pay records shortly.`
  );

  writeAuditLog({
    actorUserId: ctx.user.id,
    studentId: ctx.user.id,
    paymentId,
    action: "PAYMENT_SUBMITTED_FOR_VERIFICATION",
    targetType: "payment",
    targetId: paymentId,
    details: { utr: normalizedUtr, semesterId: semRow.id, amountPaise: authoritativeAmountPaise },
  });

  return NextResponse.json(
    {
      ok: true,
      paymentId,
      semesterId: semRow.id,
      amountPaise: authoritativeAmountPaise,
      paymentStatus: "PENDING_VERIFICATION",
      message: "Payment submitted successfully! Your BUNK'D access will unlock after admin confirmation.",
    },
    { status: 201 }
  );
}
