import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { signSessionToken } from "@/lib/auth";
import { computeSemesterAccessWindow } from "@/lib/semester-dates";

function makeAuthedRequest(url: string, options: { method?: string; body?: unknown; userId: string; role: "student" | "admin"; email: string }) {
  const token = signSessionToken({ userId: options.userId, role: options.role, email: options.email });
  return new NextRequest(url, {
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      cookie: `bunkd_session=${token}`,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
}

describe("Phase 3 End-to-End: ₹26 Google Pay QR, Admin Verification, Strict Access & Semester Expiry", () => {
  it("computes exact Asia/Kolkata semester access boundaries in UTC", () => {
    const win = computeSemesterAccessWindow({
      verifiedAtUtc: new Date("2026-08-15T10:00:00.000Z"),
      semesterStartDate: "2026-08-01",
      semesterEndDate: "2026-12-20",
    });
    expect(win.accessStartUtc).toBe("2026-08-15T10:00:00.000Z");
    // 2026-12-20 23:59:59 IST ends at 2026-12-21T00:00:00+05:30 = 2026-12-20T18:30:00.000Z
    expect(win.accessEndUtc).toBe("2026-12-20T18:30:00.000Z");

    // Payment before semester start activates on semester start date
    const preWin = computeSemesterAccessWindow({
      verifiedAtUtc: new Date("2026-07-15T10:00:00.000Z"),
      semesterStartDate: "2026-08-01",
      semesterEndDate: "2026-12-20",
    });
    expect(preWin.accessStartUtc).toBe("2026-07-31T18:30:00.000Z"); // Aug 1 00:00 IST
  });

  it("runs the full E2E student registration -> ₹26 UTR submit -> admin approval -> attendance -> expiry -> Sem 2 renewal flow", async () => {
    const tmpDb = path.join(os.tmpdir(), `bunkd-e2e-${Date.now()}.db`);
    process.env.BUNKD_SQLITE_PATH = tmpDb;

    const { getDb, uuid } = await import("@/lib/db");
    const { getAuthContext } = await import("@/lib/server-helpers");
    const { GET: getTimetable } = await import("@/app/api/timetable/route");
    const { POST: markAttendance, GET: getAttendance } = await import("@/app/api/attendance/route");
    const { POST: submitPayment } = await import("@/app/api/payments/submit/route");
    const { POST: adminPost } = await import("@/app/api/admin/route");
    const { POST: registerPost } = await import("@/app/api/auth/register/route");

    const db = getDb();

    // 1. Register a brand new Semester 1 student
    const regReq = new NextRequest("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Neha Deshmukh",
        email: "neha.d@iiitp.ac.in",
        password: "Password@123",
        misNumber: "112615019",
        program: "B.Tech",
        academicYearLabel: "1st Year",
        semesterNumber: 1,
        branchCode: "CSE",
        sectionId: "sem1-sec-a",
        labGroupCode: "G1",
      }),
    });
    const regRes = await registerPost(regReq);
    expect(regRes.status).toBe(201);
    const regJson = await regRes.json();
    const studentId = regJson.userId as string;

    // 2. Access denied (402) before payment
    const blockedTt = await getTimetable(
      makeAuthedRequest("http://localhost:3000/api/timetable", { userId: studentId, role: "student", email: "neha.d@iiitp.ac.in" })
    );
    expect(blockedTt.status).toBe(402);

    // 3. Unauthorized student cannot access admin endpoint
    const unauthAdmin = await adminPost(
      makeAuthedRequest("http://localhost:3000/api/admin", {
        method: "POST",
        userId: studentId,
        role: "student",
        email: "neha.d@iiitp.ac.in",
        body: { action: "APPROVE_PAYMENT", paymentId: "fake", confirmTransactionVerified: true },
      })
    );
    expect(unauthAdmin.status).toBe(403);

    // 4. Student submits UTR for Semester 1 -> server enforces 2600 paise (₹26) & PENDING_VERIFICATION
    const subRes = await submitPayment(
      makeAuthedRequest("http://localhost:3000/api/payments/submit", {
        method: "POST",
        userId: studentId,
        role: "student",
        email: "neha.d@iiitp.ac.in",
        body: {
          semesterId: "BTECH-2026-27-SEM-1",
          semesterNumber: 1,
          utrReference: "UTR633298765432",
        },
      })
    );
    expect(subRes.status).toBe(201);
    const subJson = await subRes.json();
    expect(subJson.amountPaise).toBe(2600);
    expect(subJson.paymentStatus).toBe("PENDING_VERIFICATION");

    // 5. Still blocked while pending (fake submission cannot unlock access)
    const stillBlocked = await getTimetable(
      makeAuthedRequest("http://localhost:3000/api/timetable", { userId: studentId, role: "student", email: "neha.d@iiitp.ac.in" })
    );
    expect(stillBlocked.status).toBe(402);

    // 6. Duplicate UTR is rejected even from another student
    const otherStudentId = uuid();
    db.prepare("INSERT INTO users (id, email, password_hash, role) VALUES (?, 'other@iiitp.ac.in', 'h', 'student')").run(otherStudentId);
    db.prepare(
      "INSERT INTO student_profiles (id, user_id, full_name, mis_number, program, academic_year_label, current_semester_number, branch_code, section_id, onboarding_completed) VALUES (?, ?, 'Other', '112615022', 'B.Tech', '1st Year', 1, 'CSE', 'sem1-sec-a', 1)"
    ).run(uuid(), otherStudentId);

    const dupUtrRes = await submitPayment(
      makeAuthedRequest("http://localhost:3000/api/payments/submit", {
        method: "POST",
        userId: otherStudentId,
        role: "student",
        email: "other@iiitp.ac.in",
        body: {
          semesterId: "BTECH-2026-27-SEM-1",
          semesterNumber: 1,
          utrReference: "utr633298765432",
        },
      })
    );
    expect(dupUtrRes.status).toBe(409);

    // 7. Admin approves Neha's payment
    const adminRow = db.prepare("SELECT id, email FROM users WHERE role = 'admin' LIMIT 1").get() as { id: string; email: string };
    const approveRes = await adminPost(
      makeAuthedRequest("http://localhost:3000/api/admin", {
        method: "POST",
        userId: adminRow.id,
        role: "admin",
        email: adminRow.email,
        body: {
          action: "APPROVE_PAYMENT",
          paymentId: subJson.paymentId,
          confirmTransactionVerified: true,
        },
      })
    );
    expect(approveRes.status).toBe(200);

    // 8. Student now accesses timetable & marks attendance
    const okTt = await getTimetable(
      makeAuthedRequest("http://localhost:3000/api/timetable", { userId: studentId, role: "student", email: "neha.d@iiitp.ac.in" })
    );
    expect(okTt.status).toBe(200);

    const markRes = await markAttendance(
      makeAuthedRequest("http://localhost:3000/api/attendance", {
        method: "POST",
        userId: studentId,
        role: "student",
        email: "neha.d@iiitp.ac.in",
        body: { subjectCode: "CPCP", sessionType: "THEORY", status: "ATTENDED" },
      })
    );
    expect(markRes.status).toBe(200);

    // 9. Simulate semester expiry -> access is denied automatically
    const afterSemEnd = new Date("2026-12-22T10:00:00.000Z");
    const expiredCtx = await getAuthContext(
      makeAuthedRequest("http://localhost:3000/api/attendance", { userId: studentId, role: "student", email: "neha.d@iiitp.ac.in" }),
      afterSemEnd
    );
    expect(expiredCtx?.accessStatus).toBe("EXPIRED");
    expect(expiredCtx?.hasActiveAccess).toBe(false);

    // Persist simulated expired end_date in DB and verify API route blocks
    db.prepare("UPDATE semester_access SET access_end = '2026-11-01T00:00:00.000Z' WHERE student_id = ?").run(studentId);
    const blockedAfterExpiry = await getAttendance(
      makeAuthedRequest("http://localhost:3000/api/attendance", { userId: studentId, role: "student", email: "neha.d@iiitp.ac.in" })
    );
    expect(blockedAfterExpiry.status).toBe(402);

    // 10. Student pays ₹26 for Semester 2 and Admin approves -> Sem 2 unlocked & Sem 1 records preserved!
    const sem2Sub = await submitPayment(
      makeAuthedRequest("http://localhost:3000/api/payments/submit", {
        method: "POST",
        userId: studentId,
        role: "student",
        email: "neha.d@iiitp.ac.in",
        body: {
          semesterId: "BTECH-2026-27-SEM-2",
          semesterNumber: 2,
          utrReference: "UTR998877665544",
        },
      })
    );
    expect(sem2Sub.status).toBe(201);
    const sem2Json = await sem2Sub.json();

    const approveSem2 = await adminPost(
      makeAuthedRequest("http://localhost:3000/api/admin", {
        method: "POST",
        userId: adminRow.id,
        role: "admin",
        email: adminRow.email,
        body: {
          action: "APPROVE_PAYMENT",
          paymentId: sem2Json.paymentId,
          confirmTransactionVerified: true,
        },
      })
    );
    expect(approveSem2.status).toBe(200);

    // Verify Sem 1 attendance record is still safely preserved
    const sem1Records = db
      .prepare("SELECT COUNT(*) as c FROM attendance_records WHERE user_id = ? AND semester_number = 1 AND is_deleted = 0")
      .get(studentId) as { c: number };
    expect(sem1Records.c).toBe(1);

    try {
      fs.unlinkSync(tmpDb);
    } catch {
      // ignore cleanup
    }
  });
});
